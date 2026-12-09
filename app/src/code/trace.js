/**
 * Shared execution-trace format produced by BOTH engines (C++ interpreter, Python/Pyodide tracer)
 * and consumed by the visualizer. Plain JSON-serialisable data only (it crosses the worker boundary).
 *
 * @typedef {{t:'prim', v:(number|string|boolean), type:string}} PrimRef   // type: 'int'|'float'|'bool'|'string'|'char'|'other'...
 * @typedef {{t:'ref', id:string}} HeapRef                                  // id keys into Step.heap ('h1', 'h2', ...; stable within a run)
 * @typedef {{t:'null'}} NullRef
 * @typedef {PrimRef|HeapRef|NullRef} ValueRef
 *
 * @typedef {Object} HeapObj
 * @property {'vector'|'array'|'list'|'map'|'set'|'struct'|'object'|'stack'|'queue'|'pq'|'deque'|'string'|'tuple'} kind
 * @property {string} type                      display type name, e.g. 'list', 'vector<int>', 'ListNode'
 * @property {ValueRef[]} [items]               sequences (vector/array/list/stack/queue/pq/deque/tuple)
 * @property {[ValueRef, (ValueRef|null)][]} [entries]  map: [key, value]; set: [key, null]
 * @property {string} [cls]                     class / struct name (object, struct)
 * @property {Object<string,ValueRef>} [fields] object / struct members
 * @property {number} [more]                    number of items/entries omitted by the size cap
 *
 * @typedef {{fn:string, line:number, locals:Object<string,ValueRef>}} Frame   // line = line currently executing in that frame
 *
 * @typedef {Object} Step
 * @property {number} line                      1-based source line
 * @property {'call'|'line'|'return'|'exception'} event
 * @property {Frame[]} stack                    outermost first; last = current frame
 * @property {Object<string,HeapObj>} heap      only objects reachable from the stack at this step
 * @property {string} stdout                    cumulative stdout up to and including this step
 * @property {ValueRef} [ret]                   on 'return': the returned value
 *
 * @typedef {{message_ar:string, message_en:string, line:(number|null), kind:'syntax'|'unsupported'|'runtime'|'limit'|'timeout'}} RunError
 * @typedef {{ok:boolean, stdout:string, error:(RunError|null), steps?:Step[], truncated:boolean, stepCount:number, result?:any}} RunResult
 */

export const isRef = v => !!v && v.t === 'ref';
export const isPrim = v => !!v && v.t === 'prim';
export const isNull = v => !!v && v.t === 'null';

/** Resolve a heap reference within a step; non-refs and dangling ids give null. */
export const deref = (step, id) => {
  const key = id && typeof id === 'object' ? id.id : id;
  return (step && step.heap && step.heap[key]) || null;
};

/** Index of the last step whose line equals `line` (or -1). */
export const lastStepAtLine = (steps, line) => {
  for (let i = (steps?.length || 0) - 1; i >= 0; i--) if (steps[i].line === line) return i;
  return -1;
};

/** Index of the first step at `line` at or after `from` (or -1). */
export const nextStepAtLine = (steps, line, from = 0) => {
  for (let i = Math.max(0, from); i < (steps?.length || 0); i++) if (steps[i].line === line) return i;
  return -1;
};

/** Innermost frame of a step. */
export const topFrame = step => (step && step.stack && step.stack[step.stack.length - 1]) || null;

/** Human-readable scalar for a ValueRef (heap refs render as '→id'). */
export const showValue = v => {
  if (!v) return '';
  if (v.t === 'null') return 'None';
  if (v.t === 'ref') return '→' + v.id;
  return typeof v.v === 'string' ? JSON.stringify(v.v) : String(v.v);
};

export const EMPTY_RESULT = Object.freeze({ ok: false, stdout: '', error: null, truncated: false, stepCount: 0 });
