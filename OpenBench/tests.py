from django.test import RequestFactory, TestCase

from OpenBench.models import Engine, Test
from OpenBench.views import build_progression_overview
from OpenBench.workloads.view_workload import build_progression_data


class ProgressionDataTests(TestCase):

    def test_build_progression_overview_collects_passed_tests(self):
        factory = RequestFactory()
        request = factory.get('/index/', {'time_control': '8.0+0.08'})

        dev = Engine.objects.create(name='dev', source='repo', sha='devsha', bench=10)
        base = Engine.objects.create(name='base', source='repo', sha='basesha', bench=5)

        Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='8.0+0.08',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='8.0+0.08',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=True,
            finished=True,
            deleted=False,
            losses=6,
            draws=2,
            wins=14,
            games=22,
        )

        Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='40+0.4',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='40+0.4',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=True,
            finished=True,
            deleted=False,
            losses=8,
            draws=4,
            wins=16,
            games=28,
        )

        progression = build_progression_overview(request)

        self.assertTrue(progression['enabled'])
        self.assertEqual(len(progression['items']), 1)
        self.assertEqual(progression['selected_time_control'], '8.0+0.08')
        self.assertIn('elo_value', progression['items'][0])
        self.assertIn('nelo_value', progression['items'][0])
        self.assertTrue(progression['global_series'])
        self.assertEqual(progression['y_tick_step'], 5)
        self.assertTrue(progression['y_ticks'])

    def test_build_progression_data_filters_and_orders_passed_tests(self):
        factory = RequestFactory()
        request = factory.get('/test/1/', {'time_control': '8.0+0.08'})

        dev = Engine.objects.create(name='dev', source='repo', sha='devsha', bench=10)
        base = Engine.objects.create(name='base', source='repo', sha='basesha', bench=5)

        workload = Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='8.0+0.08',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='8.0+0.08',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=False,
            finished=True,
            deleted=False,
        )

        Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='8.0+0.08',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='8.0+0.08',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=True,
            finished=True,
            deleted=False,
            losses=10,
            draws=3,
            wins=12,
            games=25,
        )

        Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='8.0+0.08',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='8.0+0.08',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=True,
            finished=True,
            deleted=False,
            losses=6,
            draws=2,
            wins=14,
            games=22,
        )

        Test.objects.create(
            author='tester',
            book_name='book',
            book_index=1,
            dev=dev,
            dev_repo='https://example.com/dev',
            dev_engine='dev-engine',
            dev_options='Threads=1 Hash=16',
            dev_time_control='40+0.4',
            base=base,
            base_repo='https://example.com/base',
            base_engine='base-engine',
            base_options='Threads=1 Hash=16',
            base_time_control='40+0.4',
            test_mode='SPRT',
            use_tri=True,
            use_penta=False,
            passed=True,
            finished=True,
            deleted=False,
            losses=8,
            draws=4,
            wins=16,
            games=28,
        )

        data = build_progression_data(workload, request)
        progression = data['progression']

        self.assertTrue(progression['enabled'])
        self.assertEqual(len(progression['items']), 2)
        self.assertEqual(progression['selected_time_control'], '8.0+0.08')
        self.assertEqual(progression['time_controls'], ['40+0.4', '8.0+0.08'])
