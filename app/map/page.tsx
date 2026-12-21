import ArchMap, { ReturnToPlan } from '@/components/ArchMap';
export const metadata = { title: 'System map — Binary to Hardware' };
export default function MapPage() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>System map</h1>
        <p>A conceptual view of how the pieces fit together: each layer is built from the one below it. It is not a required order — the courses in <a href="/learn">Learn</a> are. Preview a layer to see its lessons, or open its next unfinished lesson.</p>
        <ReturnToPlan />
      </div>
      <ArchMap detailed />
    </div>
  );
}
