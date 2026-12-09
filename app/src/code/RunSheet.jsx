// Notes -> Code Studio bridge: a fenced code block opened in a sheet to run / visualize / edit, then saved back into the note.
import { useState } from 'preact/hooks';
import { Playground } from './Playground.jsx';
import { Button } from '../ui/index.js';

export function RunSheet({ lang, text, onSave, onClose }) {
  const [value, setValue] = useState(text), [stdin, setStdin] = useState('');
  return <div class="cs-sheet">
    <Playground lang={lang} value={value} onChange={setValue} stdin={stdin} onStdin={setStdin}
      toolbar={<Button size="sm" variant="tinted" icon="check" disabled={value === text} onClick={() => onSave(value)}>احفظ في النوت</Button>} />
    <Button variant="plain" onClick={onClose}>إغلاق</Button>
  </div>;
}
