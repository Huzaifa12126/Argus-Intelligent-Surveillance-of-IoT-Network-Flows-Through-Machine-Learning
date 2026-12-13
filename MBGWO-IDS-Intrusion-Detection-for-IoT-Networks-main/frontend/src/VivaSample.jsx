import React, { useEffect, useState } from 'react';
import { Database, Download, FileCheck2 } from 'lucide-react';

export default function VivaSample({ onInspect }) {
  const [sample, setSample] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/data/sample-metadata.json', { signal: controller.signal })
      .then(r => r.ok ? r.json() : null).then(setSample).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!sample) return null;
  async function inspect() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/data/test.csv');
      if (!response.ok) throw Error('The local test CSV could not be loaded.');
      onInspect(new File([await response.blob()], 'test.csv', { type: 'text/csv' }));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="panel viva-sample">
    <div className="panel-head"><div><span className="eyebrow">READY FOR YOUR VIVA · REAL LOCAL DATA</span><h2>150,000 real flows, ready to explore.</h2><p>A new NF-ToN-IoT-v2 sample, downloaded locally from a public mirror.</p></div><Database size={23} className="green"/></div>
    <div className="sample-stats"><div><strong>{sample.rows.toLocaleString()}</strong><span>Total sample</span></div><div><strong>{sample.trainRows.toLocaleString()}</strong><span>Training · 80%</span></div><div><strong>{sample.testRows.toLocaleString()}</strong><span>Testing · 20%</span></div><div><strong>{Object.keys(sample.classCounts).length}</strong><span>Classes observed</span></div></div>
    <div className="sample-actions">{[['combined', 'Complete sample'], ['train', 'Training CSV'], ['test', 'Testing CSV']].map(([key, label]) => <a className="button secondary" key={key} href={`/data/${sample.files[key].name}`} download><Download size={14}/>{label}<small>{(sample.files[key].bytes / 1024**2).toFixed(1)} MB</small></a>)}{onInspect && <button className="button primary" disabled={busy} onClick={inspect}><FileCheck2 size={15}/>{busy ? 'Loading…' : 'Inspect local test sample'}</button>}</div>
    <p className="sample-note">Split matches your pipeline’s shuffle and stratified split with seed 42. CSVs contain raw flow features and labels. Dashboard model scores still refer to the historical notebook run; retraining on this new sample will produce new results.</p>
    <details className="sample-details"><summary>View source and sample class counts</summary><p>Sampling: first 150,000 valid rows from the mirror’s training file, followed by the pipeline shuffle. This is not a random draw from the full dataset.</p><a href={sample.mirror} target="_blank" rel="noreferrer">Dataset mirror ↗</a><div className="taxonomy">{Object.entries(sample.classCounts).sort((a,b) => b[1]-a[1]).map(([name, count]) => <span key={name}>{name}: {count.toLocaleString()}</span>)}</div><a href="/data/sample-metadata.json" download>Download provenance and checksums</a></details>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
