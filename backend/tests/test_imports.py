def test_backend_imports():
    from app.main import app

    assert app.title == "NOVA Backend"
    paths = {route.path for route in app.routes}
    assert "/api/v1/nova/personality" in paths
