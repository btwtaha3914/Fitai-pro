import pytest
from app.main import attempts,lock


@pytest.fixture(autouse=True)
def separate_test_traffic():
    # All TestClients use the same fake source address across otherwise isolated tests.
    with lock:
        attempts.clear()
