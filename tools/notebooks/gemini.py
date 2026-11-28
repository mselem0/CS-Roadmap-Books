"""Gemini REST client. Credentials stay local; requests only go to Google."""
import base64
import json
import os
from pathlib import Path
import re
import urllib.error
import urllib.request

CONFIG = Path.home() / '.gemini/antigravity/scratch/whatsapp-folders/data/ai_config.json'
GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models/'
DEFAULT_IMAGE_MODEL = 'gemini-3-pro-image'


class GenerationError(Exception):
    pass


def credentials():
    saved = json.loads(CONFIG.read_text()) if CONFIG.exists() else {}
    key = saved.get('apiKey') or os.getenv('GEMINI_API_KEY') or os.getenv('GOOGLE_API_KEY')
    env_file = Path.home() / '.env'
    if not key and env_file.exists():
        for line in env_file.read_text().splitlines():
            match = re.match(r'^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY)=(.+)$', line)
            if match:
                key = match[1].strip().strip('\"\x27')
                break
    if not key:
        raise GenerationError('مفتاح Gemini غير متاح في إعداد WhatsFolder.')
    return key, saved.get('model') or 'gemini-3.5-flash-lite'


def generate(parts, *, image=False, image_model=DEFAULT_IMAGE_MODEL):
    key, text_model = credentials()
    model = image_model if image else text_model
    if not re.fullmatch(r'[a-zA-Z0-9._-]+', model):
        raise GenerationError('اسم موديل Gemini غير صالح.')
    config = ({'responseModalities': ['TEXT', 'IMAGE'],
               'imageConfig': {'aspectRatio': '2:3', 'imageSize': '2K'}} if image else
              {'responseMimeType': 'application/json', 'temperature': 0.2,
               'maxOutputTokens': 30000})
    payload = {'contents': [{'role': 'user', 'parts': parts}], 'generationConfig': config}
    req = urllib.request.Request(GOOGLE + model + ':generateContent',
                                 data=json.dumps(payload).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    try:
        with urllib.request.urlopen(req, timeout=300) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        # Never expose request headers, keys, or provider response bodies to a browser/log.
        raise GenerationError(f'Google رفض الطلب (HTTP {error.code}). راجع الموديل أو الرصيد؛ لم نكرر الطلب تلقائيًا.') from None
    except (OSError, ValueError):
        raise GenerationError('تعذر إكمال الاتصال بـGemini. لم نكرر الطلب تلقائيًا لتجنب تكلفة مكررة.') from None
    candidates = result.get('candidates', [])
    if not candidates:
        raise GenerationError('Gemini لم يرجع محتوى. قد يكون الطلب محجوبًا.')
    parts = candidates[0].get('content', {}).get('parts', [])
    if image:
        for part in parts:
            if part.get('thought'):
                continue
            inline = part.get('inlineData', {})
            if inline.get('mimeType', '').startswith('image/') and inline.get('data'):
                return base64.b64decode(inline['data'], validate=True)
        raise GenerationError('Gemini لم يرجع صورة؛ لن نستخدم نصًا بدلًا منها.')
    text = ''.join(p.get('text', '') for p in parts if not p.get('thought'))
    try:
        return json.loads(text)
    except ValueError:
        raise GenerationError('Gemini رجع خطة غير مكتملة. لم يتم توليد أي صفحات إضافية.') from None


def image_part(path):
    return {'inlineData': {'mimeType': 'image/png',
                           'data': base64.b64encode(Path(path).read_bytes()).decode()}}
