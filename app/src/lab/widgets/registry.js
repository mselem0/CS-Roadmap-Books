// Widget id -> lazy loader. Lessons reference a widget with `widget: '<id>'` in data/stages/*.js.
export const WIDGETS = {
  'consistent-hashing': () => import('./ConsistentHashing.jsx').then(m => m.ConsistentHashing),
  raft: () => import('./Raft.jsx').then(m => m.Raft),
  'token-bucket': () => import('./TokenBucket.jsx').then(m => m.TokenBucket),
  'lsm-tree': () => import('./LsmTree.jsx').then(m => m.LsmTree),
  quorum: () => import('./Quorum.jsx').then(m => m.Quorum),
  estimation: () => import('../estimate/Estimate.jsx').then(m => m.EstimationPanel),
  'cache-patterns': () => import('./CachePatterns.jsx').then(m => m.CachePatterns),
};
