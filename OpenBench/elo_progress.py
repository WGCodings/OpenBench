# Data behind the Elo tab. Two sets, both drawn client-side so that the filters can be changed freely:
#
#   progress : fixed-game "progression" tests. Each one measures a version against an older reference
#              version (e.g. v9.1 or v10.0.0), so every point is an absolute gain relative to that
#              reference and nothing is counted twice.
#   sprts    : every SPRT that passed, either as a gain or as a non-regression test.

import OpenBench.stats

from OpenBench.models import Test
from OpenBench.templatetags.mytags import prettyDevName, prettyName, workload_url

def elo_progress_data():

    tests = Test.objects.filter(finished=True, deleted=False, games__gt=0, test_mode__in=['GAMES', 'SPRT'])
    tests = tests.select_related('dev', 'base')

    progress, sprts = [], []

    for test in tests.order_by('updated', 'id'):

        # Only SPRTs that passed are of interest. Fixed-game tests have no verdict
        if test.test_mode == 'SPRT' and not test.passed:
            continue

        lower, elo, upper = OpenBench.stats.Elo(test.results())

        point = {
            'id'        : test.id,
            'url'       : workload_url(test),
            'time'      : test.updated.timestamp(),
            'name'      : prettyDevName(test),
            'engine'    : test.dev_engine,
            'tc'        : test.dev_time_control,
            'games'     : test.games,
            'elo'       : round(elo, 3),
            'error'     : round(max(upper - elo, elo - lower), 3),
            'base_name' : prettyName(test.base.name),
        }

        if test.test_mode == 'GAMES':
            progress.append(point)
        else:
            point['bounds'] = [test.elolower, test.eloupper]
            point['kind']   = 'regression' if test.elolower + test.eloupper < 0 else 'gain'
            sprts.append(point)

    return { 'progress' : progress, 'sprts' : sprts }
