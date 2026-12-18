import math

def ebbinghaus_retention(t_hours: float, stability: float = 7.0) -> float:
    """R = e^(-t/S); stability grows with each successful review."""
    return math.exp(-t_hours / stability)
