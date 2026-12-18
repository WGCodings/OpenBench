from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('OpenBench', '0011_normalize_engine_source'),
    ]

    operations = [

        migrations.AddField(
            model_name='machine',
            name='paused',
            field=models.BooleanField(default=False),
        ),

        migrations.AddField(
            model_name='test',
            name='errors_acknowledged',
            field=models.BooleanField(default=False),
        ),

        migrations.AddField(
            model_name='test',
            name='ignore_all_errors',
            field=models.BooleanField(default=False),
        ),

        migrations.CreateModel(
            name='LLRSample',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('games', models.IntegerField()),
                ('llr', models.FloatField()),
                ('test', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='llr_samples', to='OpenBench.test')),
            ],
            options={
                'ordering': ['games'],
                'indexes': [models.Index(fields=['test', 'games'], name='llrsample_test_games_idx')],
            },
        ),
    ]
