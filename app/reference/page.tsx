import { REFERENCE } from '@/content/reference';
import ReferenceIndex from '@/components/reference/ReferenceIndex';

export const metadata = { title: 'C and Linux reference — Binary to Hardware' };

export default function Reference() {
  const rows = REFERENCE.map(({ id, name, cat, group, summary, aliases }) => ({ id, name, cat, group, summary, aliases }));
  return (
    <div className="page ref-page">
      <div className="page-head">
        <h1>Reference</h1>
        <p>C keywords, operators, data types, printf and scanf format specifiers, standard library functions and Linux system calls. Every entry has the syntax,
          what it does, working examples, the behavior to know and the common mistakes. Every example was compiled with gcc and its output checked.</p>
      </div>
      <ReferenceIndex rows={rows} />
    </div>
  );
}
