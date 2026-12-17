"""Keep the original python -m tests.test_* commands working after grouping by area."""
from pathlib import Path

__path__.extend(str(Path(__file__).parent / area)
                for area in ("radio", "networking", "games", "browser"))
