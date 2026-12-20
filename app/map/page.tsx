import ArchMap from '@/components/ArchMap';
export const metadata = { title: 'System map — Binary to Hardware' };
export default function MapPage() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>System map</h1>
        <p>How the whole curriculum fits together: each layer is built from the one before it. Every layer opens its next unfinished lesson.</p>
      </div>
      <ArchMap detailed />
    </div>
  );
}
