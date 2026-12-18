# Data behind the Elo tab: every SPRT that passed, plus the fixed-game
# progression tests that act as anchors. The chart itself is drawn client-side,
# so that the engine and time control filters can recompute the running total.

import OpenBench.stats

from OpenBench.models import Test
from OpenBench.templatetags.mytags import prettyDevName, prettyName, workload_url

def elo_progress_data():

    tests = Test.objects.filter(finished=True, deleted=False, games__gt=0)
    tests = tests.filter(test_mode__in=['SPRT', 'GAMES']).select_related('dev', 'base')

    points = []

    for test in tests.order_by('updated', 'id'):

        # Only SPRTs that passed are gains. Any fixed-game test is an anchor, pass or not
        if test.test_mode == 'SPRT' and not test.passed:
            continue

        lower, elo, upper = OpenBench.stats.Elo(test.results())

        if test.test_mode == 'GAMES': kind = 'anchor'
        elif test.elolower + test.eloupper < 0: kind = 'regression' # Passed non-regression
        else: kind = 'gain'

        points.append({
            'id'     : test.id,
            'url'    : workload_url(test),
            'time'   : test.updated.timestamp(),
            'kind'   : kind,
            'name'   : prettyDevName(test),
            'engine' : test.dev_engine,
            'tc'     : test.dev_time_control,
            'games'  : test.games,
            'elo'    : round(elo, 3),
            'error'  : round(max(upper - elo, elo - lower), 3),
            'bounds' : [test.elolower, test.eloupper],
            'dev'    : test.dev.sha,
            'base'   : test.base.sha,
            'base_name' : prettyName(test.base.name),
        })

    return points
