# # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
#                                                                             #
#   OpenBench is a chess engine testing framework authored by Andrew Grant.   #
#   <https://github.com/AndyGrant/OpenBench>           <andrew@grantnet.us>   #
#                                                                             #
#   OpenBench is free software: you can redistribute it and/or modify         #
#   it under the terms of the GNU General Public License as published by      #
#   the Free Software Foundation, either version 3 of the License, or         #
#   (at your option) any later version.                                       #
#                                                                             #
#   OpenBench is distributed in the hope that it will be useful,              #
#   but WITHOUT ANY WARRANTY; without even the implied warranty of            #
#   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the             #
#   GNU General Public License for more details.                              #
#                                                                             #
#   You should have received a copy of the GNU General Public License         #
#   along with this program.  If not, see <http://www.gnu.org/licenses/>.     #
#                                                                             #
# # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

# Module serves a singular purpose, to invoke:
# >>> view_workload(request, workload, type)
#
# A Workload can be a "TEST", which is an SPRT, or FIXED type
# A Workload can be a "TUNE", which is an SPSA tuning session
# A Workload can be a "DATAGEN", which is a Data Generation session

import datetime
import json

from django.db.models import BooleanField, ExpressionWrapper, F, Q
from django.utils import timezone

import OpenBench.stats
from OpenBench.llr_history import llr_history
from OpenBench.models import *


def build_progression_data(workload, request):

    time_control = (request.GET.get('time_control') or '').strip()

    qs = Test.objects.filter(
        dev=workload.dev,
        base=workload.base,
        book_name=workload.book_name,
        book_index=workload.book_index,
        test_mode='SPRT',
        passed=True,
        finished=True,
        deleted=False,
    ).order_by('creation', 'id')

    if time_control:
        qs = qs.filter(dev_time_control=time_control)

    items = []
    baseline_elo = None
    baseline_nelo = None
    previous_elo = None
    previous_nelo = None

    for test in qs:
        lower, elo, upper = OpenBench.stats.Elo(test.results())
        norm_lower, nelo, norm_upper = OpenBench.stats.Elo((test.losses, test.wins))

        if baseline_elo is None:
            baseline_elo = elo
            baseline_nelo = nelo

        elo_gain = elo - baseline_elo
        nelo_gain = nelo - baseline_nelo
        elo_delta = elo - previous_elo if previous_elo is not None else 0.0
        nelo_delta = nelo - previous_nelo if previous_nelo is not None else 0.0

        label = (test.dev.name or test.dev_engine or 'Test %d' % test.id).strip()
        short_name = label[:18] + ('…' if len(label) > 18 else '')

        items.append({
            'id': test.id,
            'name': label,
            'short_name': short_name,
            'time_control': test.dev_time_control,
            'elo': elo,
            'nelo': nelo,
            'elo_gain': elo_gain,
            'nelo_gain': nelo_gain,
            'elo_delta': elo_delta,
            'nelo_delta': nelo_delta,
        })

        previous_elo = elo
        previous_nelo = nelo

    if not items:
        return {
            'progression': {
                'enabled': False,
                'items': [],
                'time_controls': [],
                'selected_time_control': time_control,
            }
        }

    max_abs_gain = max(max(abs(item['elo_delta']) for item in items), 1.0)
    for item in items:
        item['bar_height'] = max(6, int(120 * abs(item['elo_delta']) / max_abs_gain))

    width = 720
    height = 260
    padding = 32

    def build_series(field):
        values = [item[field] for item in items]
        max_abs = max(abs(min(values)), abs(max(values)), 1.0)
        points = []
        for index, item in enumerate(items):
            x = padding + (index / max(1, len(items) - 1)) * (width - 2 * padding)
            y = height - padding - ((item[field] / max_abs) + 1.0) * ((height - 2 * padding) / 2.0)
            points.append((x, y))
        return points

    elo_points = build_series('elo_gain')
    nelo_points = build_series('nelo_gain')

    def stringify(points):
        return ' '.join(['%0.2f,%0.2f' % point for point in points])

    time_controls = sorted({
        value for value in Test.objects.filter(
            dev=workload.dev,
            base=workload.base,
            book_name=workload.book_name,
            book_index=workload.book_index,
            test_mode='SPRT',
            passed=True,
            finished=True,
            deleted=False,
        ).exclude(dev_time_control='').values_list('dev_time_control', flat=True)
    })

    return {
        'progression': {
            'enabled': True,
            'items': items,
            'time_controls': time_controls,
            'selected_time_control': time_control,
            'elo_points': elo_points,
            'nelo_points': nelo_points,
            'elo_polyline': stringify(elo_points),
            'nelo_polyline': stringify(nelo_points),
            'chart_width': width,
            'chart_height': height,
        }
    }


def view_workload(request, workload, workload_type):

    import OpenBench.views

    assert workload_type in [ 'TEST', 'TUNE', 'DATAGEN' ]

    truncated, results = fetch_results(workload, force=False)

    data = {
        'workload'          : workload,
        'results'           : json.dumps(results),
        'results_truncated' : truncated
    }
    data.update(build_progression_data(workload, request))

    if workload_type == 'TEST':
        data['type']= workload_type
        data['dev_text'] = 'Dev'
        if workload.test_mode == 'SPRT':
            data['llr_history'] = llr_history(workload)

    if workload_type == 'TUNE':
        data['type'] = workload_type
        data['dev_text'] = ''

    if workload_type == 'DATAGEN':
        data['type'] = workload_type
        data['dev_text'] = 'Dev'

    return OpenBench.views.render(request, 'workload.html', data)

def fetch_results(workload, force):

    # Bail out when there are a large number of results, unless `force`
    qs = Result.objects.filter(test=workload)
    if not force and qs.count() > 25:
        return True, []

    # One minute prior to now
    target = datetime.datetime.utcnow()
    target = target.replace(tzinfo=timezone.utc)
    target = target - datetime.timedelta(minutes=1)

    # Create `active` field for current machines
    qs = qs.select_related('machine__user').annotate(
        active=ExpressionWrapper(
            Q(machine__updated__gte=target) &
            Q(test_id=F('machine__workload')),
            output_field=BooleanField()
        )
    )

    # Only the fields consumed by the template OpenBench/workload.html
    qs = qs.values(
        'machine__id',
        'machine__user__username',
        'updated',
        'games',
        'wins',
        'losses',
        'draws',
        'timeloss',
        'crashes',
        'active',
    )

    results = [{ **result, 'updated' : result['updated'].timestamp() } for result in qs]

    return False, results