def sm2(quality: int, easiness: float, interval: int, repetitions: int):
    """SuperMemo SM-2 scheduling. quality 0-5."""
    if quality < 3:
        return easiness, 1, 0
    easiness = max(1.3, easiness + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    interval = 1 if repetitions == 0 else (6 if repetitions == 1 else int(interval * easiness))
    return easiness, interval, repetitions + 1
