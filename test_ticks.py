import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'OpenSite.settings')
django.setup()

from django.test import RequestFactory
import OpenBench.views as v

req = RequestFactory().get('/elo-progression/')
p = v.build_progression_overview(req)

print("Grid lines labels:")
for line in p['grid_lines']:
    print(f"  {line['label']}")

print("\nTick values:")
print(p.get('y_ticks', []))
