# Data behind the Elo tab: the fixed-game "progression" tests. Each one measures a
# version against an older reference version (e.g. v9.1 or v10.0.0), so every point
# is an absolute gain relative to that reference and nothing is counted twice.
# The chart itself is drawn client-side, so that the filters can be changed freely.

import OpenBench.stats

from OpenBench.models import Test
from OpenBench.templatetags.mytags import prettyDevName, prettyName, workload_url

def elo_progress_data():

    tests = Test.objects.filter(finished=True, deleted=False, games__gt=0, test_mode='GAMES')
    tests = tests.select_related('dev', 'base')

    points = []

    for test in tests.order_by('updated', 'id'):

        lower, elo, upper = OpenBench.stats.Elo(test.results())

        points.append({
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
        })

    return points
