import concurrent.futures
import json
from download_references import download, ROOT

ITEMS = [
 ('papers/Chinese/01_人脸视频深度伪造与防御技术综述.pdf', 'https://staff.ustc.edu.cn/~zhangwm/Paper/2021_2.pdf', 'pdf'),
 ('papers/Chinese/02_语音深度伪造及其检测技术研究进展.pdf', 'https://www.cjig.cn/rc-pub/front/front-article/download/67496224/lowqualitypdf/Research%20progress%20on%20speech%20deepfake%20and%20its%20detection%20techniques.pdf', 'pdf'),
 ('papers/Chinese/03_多模态深度伪造检测技术综述.pdf', 'https://ictp.caict.ac.cn/EN/article/downloadArticleFile.do?attachType=PDF&id=1486', 'pdf'),
]
if __name__ == '__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  results=list(pool.map(download,ITEMS))
 (ROOT/'manifest_chinese.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
