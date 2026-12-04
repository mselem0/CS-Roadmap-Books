// Skeleton for a fresh day note, built from the plan.
export function legacyTemplate(d, book) {
  const L = [`# يوم ${d.sequence || d.day} — ${d.title}`, ''];
  if (d.read?.length) L.push(`> ${book} — من ${d.read[0].start} لحد ${d.read[0].stop}`, '');
  if (d.focus?.length) { L.push('## الأفكار الأساسية', ''); for (const f of d.focus) L.push(`### ${f}`, '', ''); }
  L.push('## كود مهم', '', '```cpp', '', '```', '');
  L.push('## غلطات وقعت فيها', '', '- ', '');
  L.push('## أسئلة لسه مش واضحة', '', '- [ ] ', '');
  return L.join('\n');
}

/** Clean minimal starter (like opening a fresh .md file in VS Code). */
export function dayTemplate(d) {
  return `# يوم ${d.sequence || d.day} — ${d.title}\n\n`;
}
