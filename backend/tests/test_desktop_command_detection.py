from app.services.desktop_control import detect_quick_open_app, detect_quick_open_url, detect_quick_search


def test_open_app_commands():
    assert detect_quick_open_app("Open Chrome") == "Chrome"
    assert detect_quick_open_app("Calculator kholo") == "Calculator"
    assert detect_quick_open_app("ફાઇલ એક્સપ્લોરર ખોલો") == "File Explorer"
    assert detect_quick_open_app("Notepad open karo") == "Notepad"
    assert detect_quick_open_app("Chrome khol ne") == "Chrome"
    assert detect_quick_open_app("Open Visual Studio Code please") == "Visual Studio Code"


def test_open_url_and_search_commands():
    assert detect_quick_open_url("Open example.com") == "https://example.com"
    assert detect_quick_search("search for Python tutorials") == "Python tutorials"
    assert detect_quick_search("Google ma cyber security jobs search karo") == "cyber security jobs"
