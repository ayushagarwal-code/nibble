// A local status probe. Do not query media metadata, window titles or URLs.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <dwmapi.h>
#include <roapi.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Media.h>
#include <winrt/Windows.Media.Control.h>

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cwctype>
#include <string>
#include <thread>

using namespace std::chrono_literals;
using namespace winrt::Windows::Media;
using namespace winrt::Windows::Media::Control;
using Manager = GlobalSystemMediaTransportControlsSessionManager;
using Status = GlobalSystemMediaTransportControlsSessionPlaybackStatus;

static bool coversMonitor(const RECT& frame, const RECT& screen, bool maximizedCaption) {
    // Chromium and some players can retain WS_CAPTION even in fullscreen.
    // Use the visible frame, not the style alone. A maximized app must cover
    // even the small strip Windows may reserve for an auto-hidden taskbar.
    const LONG tolerance = maximizedCaption ? 0 : 1;
    return frame.left <= screen.left + tolerance && frame.top <= screen.top + tolerance &&
           frame.right >= screen.right - tolerance && frame.bottom >= screen.bottom - tolerance;
}

static bool fullscreen() {
    const HWND window = GetForegroundWindow();
    if (!window || !IsWindowVisible(window) || IsIconic(window) ||
        window == GetDesktopWindow() || window == GetShellWindow()) return false;

    wchar_t name[128]{};
    GetClassNameW(window, name, 128);
    for (const auto shell : {L"WorkerW", L"Progman", L"Shell_TrayWnd", L"Shell_SecondaryTrayWnd"}) {
        if (lstrcmpiW(name, shell) == 0) return false;
    }
    MONITORINFO monitor{sizeof(MONITORINFO)};
    if (!GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONULL), &monitor)) return false;
    RECT frame{};
    if (FAILED(DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &frame, sizeof(frame))) &&
        !GetWindowRect(window, &frame)) return false;
    const bool maximizedCaption =
        IsZoomed(window) && (GetWindowLongW(window, GWL_STYLE) & WS_CAPTION) == WS_CAPTION;
    return coversMonitor(frame, monitor.rcMonitor, maximizedCaption);
}

static bool playingVideo(Status status, MediaPlaybackType type, std::wstring id) {
    if (status != Status::Playing) return false;
    if (type == MediaPlaybackType::Video) return true;
    if (type == MediaPlaybackType::Image) return false;

    std::transform(id.begin(), id.end(), id.begin(), [](wchar_t c) {
        return static_cast<wchar_t>(std::towlower(c));
    });
    const auto has = [&](const wchar_t* text) { return id.find(text) != std::wstring::npos; };
    if (has(L"spotify") || has(L"applemusic") || has(L"itunes") || has(L"foobar2000") ||
        has(L"musicbee") || has(L"tidal") || has(L"deezer")) return false;
    // Some browsers classify even YouTube video as Music. Without reading
    // metadata, browser audio and video cannot always be distinguished.
    return type != MediaPlaybackType::Music || has(L"chrome") || has(L"chromium") ||
           has(L"msedge") || has(L"microsoftedge") || has(L"firefox") ||
           has(L"308046b0af4a39cb") || has(L"e7cf176e110c211b") || has(L"brave") ||
           has(L"opera") || has(L"vivaldi") || has(L"waterfox");
}

static bool video(const GlobalSystemMediaTransportControlsSession& session) {
    const auto info = session.GetPlaybackInfo();
    if (!info) return false;
    const auto status = info.PlaybackStatus();
    if (status != Status::Playing) return false;
    const auto kind = info.PlaybackType();
    const auto type = kind ? kind.Value() : MediaPlaybackType::Unknown;
    const bool needsId = type == MediaPlaybackType::Music || type == MediaPlaybackType::Unknown;
    return playingVideo(status, type, needsId ? session.SourceAppUserModelId().c_str() : L"");
}

// Exercise the same policy without reading any live session or requiring a desktop.
static int selfTest() {
    using Type = MediaPlaybackType;
    const struct {
        Status status;
        Type type;
        const wchar_t* app;
        bool hidden;
    } cases[] = {
        {Status::Playing, Type::Music, L"Chrome", true},  // YouTube in a browser
        {Status::Playing, Type::Music, L"Brave.Browser", true},
        {Status::Playing, Type::Video, L"MoviePlayer", true},
        {Status::Paused, Type::Music, L"Chrome", false},
        {Status::Stopped, Type::Video, L"MoviePlayer", false},
        {Status::Closed, Type::Video, L"MoviePlayer", false},
        {Status::Playing, Type::Music, L"Spotify.exe", false},
        {Status::Playing, Type::Unknown, L"SpotifyAB.SpotifyMusic", false},
        {Status::Playing, Type::Music, L"AudioPlayer", false},
        {Status::Playing, Type::Image, L"Photos", false},
    };
    int index = 0;
    for (const auto& test : cases) {
        ++index;
        if (playingVideo(test.status, test.type, test.app) != test.hidden) return index;
    }
    const RECT monitor{-1920, 0, 0, 1080};
    if (!coversMonitor(monitor, monitor, true)) return 11;
    if (coversMonitor({-1920, 0, 0, 1040}, monitor, true)) return 12;
    if (!coversMonitor(monitor, monitor, false)) return 13;
    return 0;
}

class Playback {
    Manager manager{nullptr};
    winrt::Windows::Foundation::IAsyncOperation<Manager> request{nullptr};
    std::chrono::steady_clock::time_point retry{};

public:
    bool playing() {
        using winrt::Windows::Foundation::AsyncStatus;
        try {
            if (!manager) {
                if (std::chrono::steady_clock::now() < retry) return false;
                if (!request) {
                    request = Manager::RequestAsync();
                    request.wait_for(200ms);
                }
                if (request.Status() == AsyncStatus::Started) return false;
                manager = request.GetResults();
                request = nullptr;
                if (!manager) {
                    retry = std::chrono::steady_clock::now() + 30s;
                    return false;
                }
            }
            for (const auto& session : manager.GetSessions()) {
                try {
                    if (session && video(session)) return true;
                } catch (const winrt::hresult_error&) {
                    // A session can close during enumeration.
                }
            }
        } catch (const winrt::hresult_error&) {
            // Permission denied or media service unavailable. Keep fullscreen detection alive.
            manager = nullptr;
            request = nullptr;
            retry = std::chrono::steady_clock::now() + 30s;
        }
        return false;
    }
};

int main(int argc, char** argv) {
    if (argc == 2 && std::string(argv[1]) == "--self-test") return selfTest();
    const bool once = argc == 2 && std::string(argv[1]) == "--once";
    const HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
    const bool pipe = GetFileType(input) == FILE_TYPE_PIPE;
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const HRESULT initialized = RoInitialize(RO_INIT_MULTITHREADED);
    {
        Playback playback;
        do {
            if (!once && pipe && !PeekNamedPipe(input, nullptr, 0, nullptr, nullptr, nullptr)) break;
            const auto next = std::chrono::steady_clock::now() + 1s;
            const char* state = fullscreen() ? "fullscreen" :
                (SUCCEEDED(initialized) && playback.playing() ? "playing" : "idle");
            if (std::puts(state) < 0 || std::fflush(stdout) != 0 || once) break;
            std::this_thread::sleep_until(next);
        } while (true);
    }
    if (SUCCEEDED(initialized)) RoUninitialize();
    return 0;
}
