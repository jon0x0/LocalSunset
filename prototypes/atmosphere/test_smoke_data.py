import unittest
from unittest.mock import patch, Mock
from datetime import datetime, timezone
from smoke_data import parse_series, retrieve, CACHE

class SmokeDataTests(unittest.TestCase):
    def test_subset_and_missing(self):
        text='totexttau, [2][1][1]\n[0][0], 0.12\n\n[1][0], 1.0E15\n\n\ntime, [2]\n739955.1875, 739955.3125\nlat, [1]\n39.75\n'
        times, values=parse_series(text,'totexttau',2)
        self.assertEqual(values,[.12,None])
        self.assertEqual(times[1]-times[0],10800000)
        self.assertEqual(datetime.fromtimestamp(times[0]/1000,timezone.utc).isoformat(),'2026-12-06T04:30:00+00:00')
    def test_provider_error(self):
        with self.assertRaises(ValueError):parse_series('<html>error</html>','totexttau',2)
    def test_provider_calendar_anchor(self):
        CACHE.clear()
        def response(url, **kwargs):
            if url.endswith('.dds'):text='Float32 totexttau[time = 1]'
            elif url.endswith('.das'):text='String grads_min "04:30z04dec2026";'
            else:
                name='brexttau' if 'brexttau' in url else 'totexttau'
                text=f'{name}, [1][1][1]\n[0][0], 0.12\n\n\ntime, [1]\n739955.1875\n'
            return Mock(text=text,content=text.encode(),raise_for_status=lambda:None)
        with patch('smoke_data.requests.get',side_effect=response):
            data=retrieve(39.7,-105)
        self.assertEqual(datetime.fromtimestamp(data['time'][0]/1000,timezone.utc).isoformat(),'2026-12-04T04:30:00+00:00')
        CACHE.clear()

if __name__=='__main__':unittest.main()
