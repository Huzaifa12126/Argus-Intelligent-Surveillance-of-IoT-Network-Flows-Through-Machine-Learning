import React, { useEffect, useRef, useState } from 'react';
import Papa from 'papaparse';
import { ArrowRight, BookOpen, CheckCircle2, CircleHelp, FileCheck2, FlaskConical, Sparkles, UploadCloud } from 'lucide-react';
import VivaSample from './VivaSample.jsx';
import { featureMeaning } from './featureGlossary.js';

const percent = n => `${((Math.abs(n) < 1e-10 ? 0 : n) * 100).toFixed(2)}%`;
const number = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n);
const points = n => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(2)} pp`;
async function api(url, body) {
  const response = await fetch(`/api/${url}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(typeof result.detail === 'string' ? result.detail : 'The local prediction service is unavailable. Recorded SHAP examples still work.');
  return result;
}
function Section({ title, subtitle, children, action }) { return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>; }
function LearningNote({ children }) { return <div className="hint"><BookOpen size={17}/><p>{children}</p></div>; }

export function Waterfall({ explanation }) {
  const [all, setAll] = useState(false);
  const c = explanation.contributions;
  const visible = all ? c : c.slice(0, 8);
  const rest = c.slice(visible.length);
  const rows = rest.length ? [...visible, { feature: `${rest.length} other selected features`, shapValue: rest.reduce((sum, f) => sum + f.shapValue, 0) }] : visible;
  let current = explanation.baseValue;
  const bars = rows.map(f => { const from = current; current += f.shapValue; return { ...f, from, to: current }; });
  const min = Math.min(0, ...bars.flatMap(b => [b.from, b.to])) - .05;
  const max = Math.max(1, ...bars.flatMap(b => [b.from, b.to])) + .05;
  const left = 278, width = 440, rowHeight = 33;
  const x = value => left + (value - min) / (max - min) * width;
  const height = 108 + rows.length * rowHeight;
  return <><div className="shap-chart-scroll"><svg className="waterfall" viewBox={`0 0 850 ${height}`} role="img" aria-label={`SHAP waterfall. Baseline attack probability ${percent(explanation.baseValue)} plus feature contributions equals ${percent(explanation.attackProbability)}.`}>
    {[0, .25, .5, .75, 1].map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1="37" y2={height - 35} stroke="#e3e9da" strokeDasharray="3 5"/><text x={x(t)} y={height - 15} textAnchor="middle" fill="#8a9b7c" fontSize="10">{t * 100}%</text></g>)}
    <text x="0" y="24" fontSize="12" fill="#5f7750">Baseline attack probability</text><text x={x(explanation.baseValue)} y="24" textAnchor="middle" fontSize="12" fontWeight="600" fill="#597c43">{percent(explanation.baseValue)}</text>
    {bars.map((b, i) => <g key={b.feature}><text x="0" y={62 + i * rowHeight} fontSize="10" fill="#697e58" fontFamily="Consolas, monospace">{b.feature}</text><rect x={Math.min(x(b.from), x(b.to))} y={48 + i * rowHeight} width={Math.max(1, Math.abs(x(b.to) - x(b.from)))} height="22" rx="3" fill={b.shapValue >= 0 ? '#b66a51' : '#49785d'}/><line x1={x(b.to)} x2={x(b.to)} y1={70 + i * rowHeight} y2={81 + i * rowHeight} stroke="#a6b59b" strokeDasharray="2 3"/><text x="738" y={63 + i * rowHeight} fontSize="11" fill={b.shapValue >= 0 ? '#b66a51' : '#49785d'}>{points(b.shapValue)}</text></g>)}
    <text x="0" y={64 + rows.length * rowHeight} fontSize="12" fontWeight="600" fill="#405d35">Final attack probability</text><circle cx={x(explanation.attackProbability)} cy={60 + rows.length * rowHeight} r="5" fill="#345e40"/><text x="738" y={64 + rows.length * rowHeight} fontSize="12" fontWeight="600" fill="#405d35">{percent(explanation.attackProbability)}</text>
  </svg></div><div className="shap-legend"><span><i className="risk-color"/>Positive: toward Attack</span><span><i className="benign-color"/>Negative: toward Benign</span><button className="text-button" onClick={() => setAll(v => !v)}>{all ? 'Show top 8 + remainder' : 'Show every selected feature'}</button></div><LearningNote>The bars are measured in percentage points (pp). Start at the reference probability, then add every bar to reach this flow’s attack probability. “Other features” is the exact sum of the hidden contributions.</LearningNote></>;
}

function Explanation({ value, truth, source, model }) {
  const [focused, setFocused] = useState(null);
  const positives = value.contributions.filter(f => f.shapValue > 0);
  const negatives = value.contributions.filter(f => f.shapValue < 0);
  const strongest = value.contributions[0];
  useEffect(() => setFocused(null), [value]);
  return <section className="explanation" aria-live="polite">
    <Section title="Why this prediction?" subtitle={`${source} · SHAP TreeExplainer · explaining the Attack output`} action={<span className="badge"><span/>Real SHAP values</span>}>
      <div className="prediction-summary"><div><span className="eyebrow">MODEL PREDICTION</span><h2 className={value.label ? 'risk-text' : 'green'}>{value.prediction}</h2>{truth && <p>Dataset label: <b>{truth}</b>{truth !== value.prediction && <span className="mistake-badge">Model mistake</span>}</p>}</div><div><span>Attack probability</span><strong>{percent(value.attackProbability)}</strong></div><div><span>Predicted-class probability</span><strong>{percent(value.confidence)}</strong></div><div><span>Selected input features</span><strong>{value.selectedFeatureCount}</strong></div></div>
      <div className="explanation-sentence"><Sparkles size={19}/><p>The model started from a baseline attack probability of <b>{percent(value.baseValue)}</b>. {positives.length} features pushed it toward Attack and {negatives.length} pushed it toward Benign, producing <b>{percent(value.attackProbability)}</b>. The strongest local contribution was <b>{strongest.feature}</b> ({points(strongest.shapValue)}).</p></div>
      <Waterfall key={`${source}-${value.attackProbability}`} explanation={value}/>
    </Section>
    <div className="two-columns"><Section title="Explore each feature’s contribution" subtitle="Click a row to connect the flow value with the model’s explanation"><div className="table-wrap"><table className="contribution-table"><thead><tr><th>Feature / raw value</th><th>Effect on attack probability</th></tr></thead><tbody>{value.contributions.map(f => <tr key={f.feature}><td><button onClick={() => setFocused(f)} className={focused?.feature === f.feature ? 'feature-focused' : ''}><b>{f.feature}</b><small>Value: {number(f.value)}</small></button></td><td className={f.shapValue >= 0 ? 'risk-text' : 'green'}>{points(f.shapValue)}</td></tr>)}</tbody></table></div></Section>
    <Section title={focused ? focused.feature : 'How to read this explanation'} subtitle={focused ? 'A local contribution for this flow' : 'A short guide for learners'}>
      {focused ? <><p className="body-copy">{featureMeaning[focused.feature] || "A numeric NetFlow input retained by the saved MBGWO feature mask."}</p><div className="focus-values"><div><span>Raw flow value</span><strong>{number(focused.value)}</strong></div><div><span>Scaled model value</span><strong>{number(focused.scaledValue)}</strong></div></div><p className="body-copy">For this flow, <b>{focused.feature}</b> contributed <b className={focused.shapValue >= 0 ? 'risk-text' : 'green'}>{points(focused.shapValue)}</b> to the Attack output relative to the training-path baseline. {focused.shapValue > 0 ? 'It pushed the model toward Attack.' : focused.shapValue < 0 ? 'It pushed the model toward Benign.' : 'It did not change the output relative to this background.'}</p><LearningNote>This does not mean changing the feature by one unit will change the probability by this amount. SHAP distributes the model’s prediction across features relative to the training-path reference distribution.</LearningNote></> : <ul className="shap-reading"><li><b>Baseline</b><p>The reference Attack probability, derived from training sample counts recorded along the forest’s decision paths.</p></li><li><b>Positive / negative contribution</b><p>A feature increases / decreases the Attack output. This convention stays the same for benign predictions.</p></li><li><b>Probability is not certainty</b><p>The forest’s class probability is not a calibrated guarantee. The model can make confident mistakes.</p></li><li><b>Explanation is not causation</b><p>Contributions describe model associations. Correlated features can share credit.</p></li></ul>}
      <div className="additivity"><CheckCircle2 size={17}/><div><b>Explanation verified</b><p>{percent(value.baseValue)} {value.sumContributions < 0 ? "−" : "+"} {Math.abs(value.sumContributions * 100).toFixed(2)} pp = {percent(value.reconstructedProbability)}</p><small>Numerical difference from prediction: {value.additivityError.toExponential(2)}</small></div></div>
      {!!value.outsideObservedRange?.length && <p className="error">Outside the observed scaler-fit range: {value.outsideObservedRange.join(', ')}. Treat extrapolated predictions cautiously.</p>}
      {model && <details className="sample-details"><summary>About this saved model</summary><p>{model.name} · {model.trainRows.toLocaleString()} training / {model.testRows.toLocaleString()} test flows. This export’s test accuracy: {percent(model.metrics.accuracy)}. Historical comparison charts show a different saved run.</p><p>{model.source}</p><p>Method: path-dependent Tree SHAP on Random Forest probability outputs. Baseline: recorded training-path counts.</p>{model.limitations.map(s => <p key={s}>• {s}</p>)}</details>}
    </Section></div>
  </section>;
}

export default function LearningPrediction({ data }) {
  const [demo, setDemo] = useState(null), [demoId, setDemoId] = useState('');
  const [health, setHealth] = useState(null), [report, setReport] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState('');
  const [predictions, setPredictions] = useState(null), [explanation, setExplanation] = useState(null);
  const [model, setModel] = useState(null), [selectedRow, setSelectedRow] = useState(null), [mode, setMode] = useState('examples');
  const input = useRef(null), operation = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/artifacts/learning-demo.json', { signal: controller.signal }).then(r => r.ok ? r.json() : null).then(value => { setDemo(value); if (value) setDemoId(value.examples[0].id); }).catch(() => {});
    api('health').then(setHealth).catch(() => setHealth({ prediction_available: false }));
    return () => controller.abort();
  }, []);
  const example = demo?.examples.find(e => e.id === demoId);
  function inspect(file) {
    const id = ++operation.current;
    setError(''); setReport(null); setPredictions(null); setExplanation(null); setSelectedRow(null); setMode('upload'); setBusy('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) return setError('Choose a CSV file of exported NetFlow records.');
    if (file.size > 10 * 1024 * 1024) return setError('Choose a CSV smaller than 10 MB. Only the first 100 rows are inspected and sent for inference.');
    setBusy('parse');
    Papa.parse(file, { delimiter: ',', header: true, skipEmptyLines: 'greedy', preview: 101, complete: result => {
      if (id !== operation.current) return;
      setBusy('');
      if (result.errors.length) return setError(`CSV could not be read: ${result.errors[0].message}`);
      const headers = result.meta.fields || [], rows = result.data.slice(0, 100);
      if (!rows.length) return setError('The CSV contains no flow records.');
      const missing = data.features.filter(f => !headers.includes(f));
      const invalid = rows.flatMap((r, i) => data.features.filter(f => headers.includes(f) && (r[f].trim() === '' || !Number.isFinite(Number(r[f])))).map(f => `Row ${i + 1}: ${f}`));
      setReport({ name: file.name, headers, rows, missing, invalid, truncated: result.data.length > 100 });
    }, error: e => { if (id === operation.current) { setBusy(''); setError(e.message); } } });
  }
  async function predict() {
    const id = ++operation.current;
    setBusy('predict'); setError(''); setExplanation(null); setSelectedRow(null);
    try {
      const result = await api('predict', { records: report.rows });
      if (id !== operation.current) return;
      setPredictions(result.predictions); setModel(result.model); setHealth({ prediction_available: true });
    } catch (e) { if (id === operation.current) setError(e.message); }
    finally { if (id === operation.current) setBusy(''); }
  }
  async function explain(index) {
    const id = ++operation.current;
    setSelectedRow(index); setExplanation(null); setBusy('explain'); setError('');
    try {
      const result = await api('explain', { record: report.rows[index] });
      if (id === operation.current) setExplanation(result);
    } catch (e) { if (id === operation.current) setError(e.message); }
    finally { if (id === operation.current) setBusy(''); }
  }
  return <><div className="page-intro"><span className="eyebrow">06 / PREDICT, EXPLAIN, UNDERSTAND</span><h1>Don’t just see a prediction.<br/>Understand what shaped it.</h1><p>Real Random Forest predictions explained with SHAP feature contributions. Follow the evidence, one flow at a time.</p></div>
    <div className="learning-tabs" role="group" aria-label="Prediction source"><button aria-pressed={mode === 'examples'} className={mode === 'examples' ? 'selected' : ''} onClick={() => setMode('examples')}><FlaskConical size={16}/>Viva examples</button><button aria-pressed={mode === 'upload'} className={mode === 'upload' ? 'selected' : ''} onClick={() => setMode('upload')}><UploadCloud size={16}/>Upload CSV</button><span className="badge" data-testid="api-status"><span/>{health?.prediction_available ? 'Local prediction API ready' : 'Recorded examples work offline'}</span></div>
    {mode === 'examples' ? <>
      <Section title="Explore real held-out predictions" subtitle="Recorded Tree SHAP values from the newly trained model · no Python server needed to explore these examples">
        {demo ? <><div className="example-picker"><label htmlFor="example">Choose a test flow</label><select id="example" value={demoId} onChange={e => setDemoId(e.target.value)}>{demo.examples.map(e => <option value={e.id} key={e.id}>Test row {e.testRow} · predicted {e.explanation.prediction}{e.explanation.prediction !== e.truth ? ' · mistake' : ''}</option>)}</select><span>Dataset attack type: <b>{example?.trueAttackType}</b></span></div><LearningNote>Attack type is the known dataset label, not a model prediction. This binary model predicts Benign or Attack. Examples deliberately include mistakes and uncertain decisions for learning; they do not represent the overall error rate.</LearningNote></> : <p className="body-copy">No saved SHAP examples yet. Run the separate model export, then refresh this page.</p>}
      </Section>
      {example && <Explanation key={example.id} value={example.explanation} truth={example.truth} source={`Recorded test row ${example.testRow}`} model={demo.model}/>}
    </> : <>
      <div className="notice"><CircleHelp size={18}/><p>Upload a CSV to inspect it locally. Clicking <b>Predict inspected rows</b> sends only the first 100 parsed rows to your local Python API. Then choose a row to compute its real SHAP explanation. Confidence is an uncalibrated class probability.</p></div>
      <VivaSample onInspect={inspect}/>
      <Section title="Inspect a flow CSV" subtitle="Up to 10 MB · first 100 rows · no training runs during prediction">
        <div className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); inspect(e.dataTransfer.files[0]); }}><div className="upload-icon"><UploadCloud size={28}/></div><h3>Drop a flow file here</h3><p>Raw NetFlow columns, before scaling and feature selection</p><button className="button primary" disabled={!!busy} onClick={() => input.current.click()}>Choose CSV file<ArrowRight size={15}/></button><input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Upload NetFlow CSV" onChange={e => { inspect(e.target.files[0]); e.target.value = ''; }}/><small>Inspection stays in your browser. Prediction uses localhost only.</small></div>
        {report && <div className="upload-summary"><FileCheck2 size={22}/><div><b>{report.name}</b><p>{report.rows.length}{report.truncated ? '+' : ''} rows previewed · {report.headers.length} columns</p></div><span className="badge"><span/>{report.missing.length || report.invalid.length ? 'Input needs attention' : 'Input schema looks valid'}</span></div>}
        {!!report?.missing.length && <p className="error">Missing {report.missing.length} required columns: {report.missing.join(', ')}</p>}
        {!!report?.invalid.length && <p className="error">{report.invalid.length} invalid numeric values in the preview. {report.invalid.slice(0, 4).join('; ')}</p>}
        {report && !report.missing.length && !report.invalid.length && <div className="prediction-actions"><button className="button primary" disabled={!!busy} onClick={predict}><Sparkles size={15}/>{busy === 'predict' ? 'Predicting…' : 'Predict inspected rows'}</button><span>Exactly {report.rows.length} previewed rows will be analyzed.</span></div>}
        {busy === 'parse' && <p className="body-copy" role="status">Inspecting CSV…</p>}
      </Section>
      {predictions && <Section title="Prediction results" subtitle={`${predictions.length} inspected flows · select a row to explain the decision`}><div className="prediction-counts"><span>Attack: <b>{predictions.filter(p => p.label === 1).length}</b></span><span>Benign: <b>{predictions.filter(p => p.label === 0).length}</b></span></div><div className="table-wrap prediction-table"><table><thead><tr><th>Flow</th><th>Prediction</th><th>Class probability</th><th>Attack probability</th><th>Learn why</th></tr></thead><tbody>{predictions.map((p, i) => <tr key={p.row} className={selectedRow === i ? 'selected-row' : ''}><td>{p.row}</td><td className={p.label ? 'risk-text' : 'green'}>{p.prediction}</td><td>{percent(p.confidence)}</td><td>{percent(p.attackProbability)}</td><td><button className="text-button" disabled={!!busy} onClick={() => explain(i)}><BookOpen size={14}/>Explain row {p.row}</button></td></tr>)}</tbody></table></div></Section>}
      {busy === 'explain' && <p className="shap-loading" role="status">Computing real Tree SHAP contributions for flow {selectedRow + 1}…</p>}
      {explanation && <Explanation value={explanation} source={`Uploaded flow ${selectedRow + 1}`} model={model}/>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}
