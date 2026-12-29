from nova_desktop_agent.app_catalog import InstalledApp, find_installed_app, normalize_name


def test_normalize_name_ignores_punctuation_and_case():
    assert normalize_name("Visual Studio Code (User)") == "visual studio code user"


def test_finds_exact_installed_application():
    apps = [
        InstalledApp("Google Chrome", "Google.Chrome", "appid"),
        InstalledApp("Visual Studio Code", "C:/VSCode.lnk", "shortcut"),
    ]
    item, suggestions = find_installed_app("Google Chrome", apps)
    assert item is not None
    assert item.name == "Google Chrome"
    assert suggestions == ["Google Chrome"]


def test_finds_common_short_name_from_catalogue():
    apps = [InstalledApp("Microsoft Edge", "Microsoft.Edge", "appid")]
    item, _ = find_installed_app("edge", apps)
    assert item is not None
    assert item.name == "Microsoft Edge"


def test_does_not_launch_unknown_name_by_fuzzy_guess():
    apps = [InstalledApp("Visual Studio Code", "C:/VSCode.lnk", "shortcut")]
    item, suggestions = find_installed_app("random unknown application", apps)
    assert item is None
    assert suggestions == []


def test_browser_profile_directory_isolated_by_nova_user():
    from nova_desktop_agent.browser import BrowserController

    first = BrowserController._profile_directory("parth-user-id")
    second = BrowserController._profile_directory("jiya-user-id")
    assert first != second
    assert first.parent == second.parent



def test_finds_application_from_gujarati_script_alias():
    apps = [InstalledApp("Calculator", "C:/Windows/System32/calc.exe", "command")]
    item, _ = find_installed_app("કેલ્ક્યુલેટર", apps)
    assert item is not None
    assert item.name == "Calculator"
