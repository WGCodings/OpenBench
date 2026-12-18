# Sparse LLR history for SPRT tests, shown as a chart on the test page.
#
# A sample is stored whenever a test has played MIN_STEP games, or 1 / GROWTH of
# its current game count, past the previous sample. That keeps a million game
# test at a few hundred rows, while still being dense early on, when the LLR moves.

from OpenBench.models import LLRSample

MIN_STEP = 100
GROWTH   = 100

def record_llr_sample(test):

    # Must be called with the Test locked, so that two workers cannot both insert
    if test.test_mode != 'SPRT' or test.games <= 0:
        return

    last = LLRSample.objects.filter(test=test).order_by('-games').values_list('games', flat=True).first()

    if last is None or test.games >= last + max(MIN_STEP, last // GROWTH):
        LLRSample.objects.create(test=test, games=test.games, llr=test.currentllr)

def llr_history(test):

    # Always start from the origin, and end on the live values
    points = [{ 'games' : 0, 'llr' : 0.0 }]
    points += [{ 'games' : x.games, 'llr' : x.llr } for x in LLRSample.objects.filter(test=test, games__lt=test.games)]
    points.append({ 'games' : test.games, 'llr' : test.currentllr })

    return {
        'points' : points,
        'lower'  : test.lowerllr,
        'upper'  : test.upperllr,
        'status' : 'Passed' if test.passed else 'Failed' if test.failed else 'Running',
    }
