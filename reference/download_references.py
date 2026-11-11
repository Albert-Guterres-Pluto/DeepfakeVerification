import concurrent.futures
import hashlib
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
ITEMS = [
    ('papers/01_FaceForensicsPlusPlus_2019.pdf', 'https://arxiv.org/pdf/1901.08971', 'pdf'),
    ('papers/02_Audio_Deepfake_Detection_Survey_2023.pdf', 'https://arxiv.org/pdf/2308.14970', 'pdf'),
    ('papers/03_FakeAVCeleb_2021.pdf', 'https://arxiv.org/pdf/2108.05080', 'pdf'),
    ('papers/04_AASIST_2022.pdf', 'https://arxiv.org/pdf/2110.01200', 'pdf'),
    ('tools/source/AASIST.zip', 'https://codeload.github.com/clovaai/aasist/zip/refs/heads/main', 'zip'),
    ('tools/source/DeepfakeBench.zip', 'https://codeload.github.com/SCLBD/DeepfakeBench/zip/refs/heads/main', 'zip'),
    ('tools/pages/Resemble_Detect.html', 'https://docs.resemble.ai/detect', 'html'),
    ('tools/pages/Resemble_Platform.html', 'https://app.resemble.ai/', 'html'),
    ('tools/pages/Reality_Defender.html', 'https://www.realitydefender.com/platform/technology', 'html'),
    ('tools/pages/Reality_Defender_Walkthrough.html', 'https://www.realitydefender.com/insights/how-to-detect-deepfakes-with-reality-defenders-web-application', 'html'),
    ('tools/pages/Hive_Demo.html', 'https://thehive.ai/demos/ai-generated-content-detection', 'html'),
    ('tools/pages/CodeArts_Download.html', 'https://codearts.huaweicloud.com/download.html', 'html'),
    ('tools/pages/Huawei_Skills.html', 'https://skills.huaweicloud.com/', 'html'),
]

def download(item):
    name, url, kind = item
    result = {'file': name, 'url': url}
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=90) as response:
            data = response.read()
            result['resolved_url'] = response.url
        if kind == 'pdf' and not data.startswith(b'%PDF-'):
            raise ValueError('Response is not a PDF')
        if kind == 'zip' and not data.startswith(b'PK'):
            raise ValueError('Response is not a ZIP')
        target = ROOT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        result.update(status='downloaded', bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
    except Exception as exc:
        result.update(status='failed', error=str(exc))
    print(json.dumps(result, ensure_ascii=False), flush=True)
    return result

if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(download, ITEMS))
    (ROOT / 'manifest.json').write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
