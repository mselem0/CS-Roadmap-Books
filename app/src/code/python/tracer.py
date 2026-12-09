# Python execution tracer for Code Studio. Loaded as a string and exec'd once inside Pyodide.
# Entry point: run_user(source, stdin, trace, max_steps, entry_json) -> JSON string (RunResult, see src/code/trace.js).
import sys, io, json, re, types, inspect, collections, builtins

_FILE = '<user>'
_MAX_ITEMS = 200      # per container, per step
_MAX_HEAP = 400       # heap objects per step
_MAX_STDOUT = 60000


class _Limit(BaseException):
    pass


class _Out:
    def __init__(self):
        self.parts = []
        self.size = 0
        self.cut = False

    def write(self, s):
        if not isinstance(s, str):
            s = str(s)
        room = _MAX_STDOUT - self.size
        if room <= 0:
            self.cut = True
            return len(s)
        if len(s) > room:
            s = s[:room]
            self.cut = True
        self.parts.append(s)
        self.size += len(s)
        return len(s)

    def flush(self):
        pass

    def isatty(self):
        return False

    def getvalue(self):
        return ''.join(self.parts) + ('\n...[output truncated]' if self.cut else '')


_PRELUDE = '''
from typing import *
import collections, heapq, bisect, math, itertools, functools, re, string, random
from collections import deque, defaultdict, Counter, OrderedDict
'''

_LISTNODE = '''
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
'''

_TREENODE = '''
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
'''


# ---------------------------------------------------------------- snapshotting
class _Ids:
    def __init__(self):
        self.map = {}
        self.keep = []  # keep objects alive so id() is never reused within a run

    def get(self, obj):
        k = id(obj)
        h = self.map.get(k)
        if h is None:
            h = 'h%d' % (len(self.map) + 1)
            self.map[k] = h
            self.keep.append(obj)
        return h


_SKIP_TYPES = (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, types.MethodType, type)


def _kind_of(v):
    if isinstance(v, dict):
        return 'map'
    if isinstance(v, (set, frozenset)):
        return 'set'
    if isinstance(v, collections.deque):
        return 'deque'
    if isinstance(v, list):
        return 'list'
    if isinstance(v, tuple) and not hasattr(v, '_fields'):
        return 'tuple'
    if isinstance(v, tuple):
        return 'tuple'
    return None


class _Snap:
    def __init__(self, ids):
        self.ids = ids
        self.heap = {}
        self.queue = []

    def ref(self, v):
        if v is None:
            return {'t': 'null'}
        if v is True or v is False:
            return {'t': 'prim', 'v': v, 'type': 'bool'}
        if isinstance(v, int):
            if abs(v) > 9007199254740991:
                return {'t': 'prim', 'v': str(v), 'type': 'int'}
            return {'t': 'prim', 'v': int(v), 'type': 'int'}
        if isinstance(v, float):
            if v != v or v in (float('inf'), float('-inf')):
                return {'t': 'prim', 'v': repr(v), 'type': 'float'}
            return {'t': 'prim', 'v': v, 'type': 'float'}
        if isinstance(v, str):
            return {'t': 'prim', 'v': v if len(v) <= 300 else v[:300] + '...', 'type': 'string'}
        if isinstance(v, (bytes, bytearray, range, complex)) or isinstance(v, _SKIP_TYPES) or not hasattr(v, '__dict__') and _kind_of(v) is None:
            try:
                r = repr(v)
            except Exception:
                r = '<?>'
            return {'t': 'prim', 'v': r[:120], 'type': 'other'}
        h = self.ids.get(v)
        if h not in self.heap:
            if len(self.heap) >= _MAX_HEAP:
                return {'t': 'prim', 'v': '...', 'type': 'other'}
            self.heap[h] = None
            self.queue.append((h, v))
        return {'t': 'ref', 'id': h}

    def drain(self):
        q = self.queue
        while q:
            h, v = q.pop()
            self.heap[h] = self.build(v)

    def build(self, v):
        kind = _kind_of(v)
        tname = type(v).__name__
        if kind == 'map':
            items = list(v.items())
            ent = [[self.ref(k), self.ref(x)] for k, x in items[:_MAX_ITEMS]]
            o = {'kind': 'map', 'type': tname if tname != 'dict' else 'dict', 'entries': ent}
            if len(items) > _MAX_ITEMS:
                o['more'] = len(items) - _MAX_ITEMS
            return o
        if kind == 'set':
            try:
                items = sorted(v)
            except Exception:
                items = list(v)
            o = {'kind': 'set', 'type': tname, 'entries': [[self.ref(k), None] for k in items[:_MAX_ITEMS]]}
            if len(items) > _MAX_ITEMS:
                o['more'] = len(items) - _MAX_ITEMS
            return o
        if kind in ('list', 'tuple', 'deque'):
            items = list(v)
            o = {'kind': kind, 'type': tname, 'items': [self.ref(x) for x in items[:_MAX_ITEMS]]}
            if len(items) > _MAX_ITEMS:
                o['more'] = len(items) - _MAX_ITEMS
            return o
        fields = {}
        d = getattr(v, '__dict__', None)
        if isinstance(d, dict):
            for k, x in list(d.items()):
                if isinstance(k, str) and not k.startswith('__'):
                    fields[k] = self.ref(x)
        slots = getattr(type(v), '__slots__', None)
        if slots and isinstance(slots, (tuple, list)):
            for k in slots:
                if isinstance(k, str) and hasattr(v, k):
                    fields[k] = self.ref(getattr(v, k))
        return {'kind': 'object', 'type': tname, 'cls': tname, 'fields': fields}


def _fn_name(code):
    n = getattr(code, 'co_qualname', None) or code.co_name
    return n.replace('<locals>.', '')


def _frame_locals(f, snap, base):
    out = {}
    try:
        items = list(f.f_locals.items())
    except Exception:
        return out
    is_mod = f.f_code.co_name == '<module>'
    for k, x in items:
        if not isinstance(k, str) or k.startswith('__') or k.startswith('.'):
            continue
        if isinstance(x, _SKIP_TYPES):
            continue
        if is_mod and k in base and base[k] is x:
            continue
        out[k] = snap.ref(x)
    return out


# ---------------------------------------------------------------- the run
class _Ctx:
    pass


def _make_tracer(ctx):
    def local(frame, event, arg):
        ctx.count += 1
        if ctx.count > ctx.max_steps:
            ctx.limit = True
            raise _Limit()
        if ctx.trace:
            _record(ctx, frame, event, arg)
        return local

    def glob(frame, event, arg):
        if frame.f_code.co_filename != _FILE:
            return None
        return local(frame, event, arg)

    return glob


def _record(ctx, frame, event, arg):
    snap = _Snap(ctx.ids)
    frames = []
    f = frame
    while f is not None:
        if f.f_code.co_filename == _FILE:
            frames.append(f)
        f = f.f_back
    frames.reverse()
    stack = [{'fn': _fn_name(fr.f_code), 'line': fr.f_lineno, 'locals': _frame_locals(fr, snap, ctx.base)} for fr in frames]
    step = {'line': frame.f_lineno, 'event': event, 'stack': stack, 'stdout': ctx.out.getvalue()}
    if event == 'return':
        step['ret'] = snap.ref(arg)
    snap.drain()
    step['heap'] = snap.heap
    ctx.last_line = frame.f_lineno
    ctx.steps.append(step)


def _err(kind, en, ar, line):
    return {'message_ar': ar, 'message_en': en, 'line': line, 'kind': kind}


_AR = {
    'ZeroDivisionError': 'قسمة على صفر',
    'IndexError': 'فهرس خارج حدود القائمة',
    'KeyError': 'مفتاح غير موجود في القاموس',
    'NameError': 'اسم غير معرّف',
    'TypeError': 'خطأ في نوع القيمة',
    'ValueError': 'قيمة غير صالحة',
    'AttributeError': 'خاصية أو دالة غير موجودة',
    'RecursionError': 'تجاوز عمق الاستدعاء الذاتي (recursion)',
    'EOFError': 'لا توجد مدخلات كافية (input)',
    'AssertionError': 'فشل شرط assert',
    'StopIteration': 'انتهت العناصر',
    'OverflowError': 'تجاوز الحد المسموح للرقم',
    'MemoryError': 'نفدت الذاكرة',
    'ImportError': 'تعذّر استيراد الوحدة',
    'ModuleNotFoundError': 'الوحدة غير متاحة',
}


def _runtime_error(e):
    tb = e.__traceback__
    line = None
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == _FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    name = type(e).__name__
    msg = str(e)
    en = name + (': ' + msg if msg else '')
    ar = _AR.get(name, 'خطأ أثناء التنفيذ')
    ar = ar + (' (السطر %d)' % line if line else '') + ': ' + en
    return _err('runtime', en, ar, line)


def _syntax_error(e):
    line = e.lineno
    msg = e.msg or 'invalid syntax'
    en = 'SyntaxError: ' + msg
    ar = 'خطأ في الصياغة' + (' (السطر %d)' % line if line else '') + ': ' + msg
    return _err('syntax', en, ar, line)


# ---------------------------------------------------------------- LeetCode-style helpers
def _list_from(arr, g):
    LN = g['ListNode']
    head = None
    for v in reversed(arr):
        n = LN(v)
        n.next = head
        head = n
    return head


def _tree_from(arr, g):
    TN = g['TreeNode']
    if not arr or arr[0] is None:
        return None
    root = TN(arr[0])
    q = collections.deque([root])
    i = 1
    while q and i < len(arr):
        node = q.popleft()
        if i < len(arr) and arr[i] is not None:
            node.left = TN(arr[i])
            q.append(node.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            node.right = TN(arr[i])
            q.append(node.right)
        i += 1
    return root


def _convert_arg(a, ann, g):
    s = ann if isinstance(ann, str) else str(ann) if ann is not inspect.Parameter.empty else ''
    if 'ListNode' in s:
        if re.match(r'^\s*(typing\.)?(List|list)\[', s):
            return [_list_from(x, g) if isinstance(x, list) else x for x in a]
        return _list_from(a, g) if isinstance(a, list) else a
    if 'TreeNode' in s:
        if re.match(r'^\s*(typing\.)?(List|list)\[', s):
            return [_tree_from(x, g) if isinstance(x, list) else x for x in a]
        return _tree_from(a, g) if isinstance(a, list) else a
    return a


def _to_json(v, depth=0):
    n = type(v).__name__
    if v is None or isinstance(v, (bool, str)):
        return v
    if isinstance(v, int):
        return v if abs(v) <= 9007199254740991 else str(v)
    if isinstance(v, float):
        return v if v == v and v not in (float('inf'), float('-inf')) else repr(v)
    if depth > 50:
        return None
    if n == 'ListNode':
        out, seen = [], 0
        while v is not None and seen < 100000:
            out.append(_to_json(v.val, depth + 1))
            v = v.next
            seen += 1
        return out
    if n == 'TreeNode':
        out, q = [], collections.deque([v])
        while q:
            node = q.popleft()
            if node is None:
                out.append(None)
                continue
            out.append(_to_json(node.val, depth + 1))
            q.append(node.left)
            q.append(node.right)
            if len(out) > 100000:
                break
        while out and out[-1] is None:
            out.pop()
        return out
    if isinstance(v, (list, tuple, collections.deque)):
        return [_to_json(x, depth + 1) for x in v]
    if isinstance(v, (set, frozenset)):
        try:
            return [_to_json(x, depth + 1) for x in sorted(v)]
        except Exception:
            return [_to_json(x, depth + 1) for x in v]
    if isinstance(v, dict):
        return {str(k): _to_json(x, depth + 1) for k, x in v.items()}
    try:
        return repr(v)
    except Exception:
        return None


def run_user(source, stdin='', trace=True, max_steps=20000, entry_json=None):
    entry = json.loads(entry_json) if entry_json else None
    out = _Out()
    ctx = _Ctx()
    ctx.trace = bool(trace)
    ctx.max_steps = int(max_steps)
    ctx.count = 0
    ctx.limit = False
    ctx.steps = []
    ctx.ids = _Ids()
    ctx.out = out
    ctx.base = {}
    ctx.last_line = None
    error = None
    result = None
    has_result = False

    try:
        code = compile(source, _FILE, 'exec')
    except SyntaxError as e:
        return json.dumps({'ok': False, 'stdout': '', 'error': _syntax_error(e), 'truncated': False, 'stepCount': 0}, ensure_ascii=False)
    except (ValueError, MemoryError, RecursionError) as e:
        return json.dumps({'ok': False, 'stdout': '', 'error': _err('syntax', 'SyntaxError: ' + str(e), 'خطأ في الصياغة: ' + str(e), None), 'truncated': False, 'stepCount': 0}, ensure_ascii=False)

    g = {'__name__': '__main__', '__builtins__': builtins}
    if entry:
        exec(_PRELUDE, g)
        if not re.search(r'^\s*class\s+ListNode\b', source, re.M):
            exec(_LISTNODE, g)
        if not re.search(r'^\s*class\s+TreeNode\b', source, re.M):
            exec(_TREENODE, g)
        ctx.base = dict(g)

    old = (sys.stdout, sys.stderr, sys.stdin)
    sys.stdout = out
    sys.stderr = out
    sys.stdin = io.StringIO(stdin or '')
    tracer = _make_tracer(ctx)
    try:
        try:
            if entry:
                if entry.get('trace_module'):
                    sys.settrace(tracer)
                exec(code, g)
                sys.settrace(None)
                fn_name = entry.get('fn')
                cls = entry.get('className')
                if cls:
                    if cls not in g:
                        raise NameError("class '%s' is not defined" % cls)
                    target = getattr(g[cls](), fn_name, None)
                else:
                    target = g.get(fn_name)
                if target is None or not callable(target):
                    raise NameError("function '%s' is not defined" % fn_name)
                try:
                    sig = inspect.signature(target)
                    params = list(sig.parameters.values())
                except (TypeError, ValueError):
                    params = []
                args = list(entry.get('args') or [])
                conv = []
                for i, a in enumerate(args):
                    ann = params[i].annotation if i < len(params) else inspect.Parameter.empty
                    conv.append(_convert_arg(a, ann, g))
                sys.settrace(tracer)
                try:
                    res = target(*conv)
                finally:
                    sys.settrace(None)
                result = _to_json(res)
                if res is None:  # an empty linked list / tree is returned as None: report it as []
                    try:
                        ra = str(inspect.signature(target).return_annotation)
                    except (TypeError, ValueError):
                        ra = ''
                    if ('ListNode' in ra or 'TreeNode' in ra) and not re.match(r'^\s*(typing\.)?(List|list)\[', ra):
                        result = []
                has_result = True
            else:
                sys.settrace(tracer)
                try:
                    exec(code, g)
                finally:
                    sys.settrace(None)
        finally:
            sys.settrace(None)
    except _Limit:
        error = _err('limit',
                     'Step limit exceeded (%d steps). Possible infinite loop.' % ctx.max_steps,
                     'تم تجاوز الحد الأقصى للخطوات (%d). ربما توجد حلقة لا نهائية.' % ctx.max_steps,
                     ctx.last_line)
    except SystemExit:
        pass
    except SyntaxError as e:
        error = _syntax_error(e)
    except BaseException as e:
        error = _runtime_error(e)
    finally:
        sys.stdout, sys.stderr, sys.stdin = old

    res = {
        'ok': error is None,
        'stdout': out.getvalue(),
        'error': error,
        'truncated': bool(ctx.limit),
        'stepCount': ctx.count,
    }
    if ctx.trace:
        res['steps'] = ctx.steps
    if has_result:
        res['result'] = result
    return json.dumps(res, ensure_ascii=False, default=str)
