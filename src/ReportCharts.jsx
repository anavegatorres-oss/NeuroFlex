import React from "react";
import "./reportCharts.css";

const percent = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const outcomes = [
  ["Aciertos", "#087c50"],
  ["Errores", "#c52c44"],
  ["Omisiones", "#e6a000"],
  ["Comisiones", "#7535b7"],
  ["Falsas alarmas", "#1675cd"],
];

function responseCounts({ correct, errors, omissions, commissions, falseAlarms, errorsIncludeDetails }) {
  const details = [omissions, commissions, falseAlarms].map(count);
  const errorCount = count(errors);
  const detailedErrors = details.reduce((sum, value) => sum + (value ?? 0), 0);
  const otherErrors = errorCount !== null && errorsIncludeDetails
    ? Math.max(0, errorCount - detailedErrors)
    : errorCount;
  return [count(correct), otherErrors, ...details];
}

export function CognitiveReportCharts({ areas, responses, areaTitle, unit = "%", showTaskBreakdown = false }) {
  const points = areas.filter(({ value }) => Number.isFinite(value) && value >= 0 && value <= 100);
  const tallies = outcomes.map(() => ({ total: 0, recorded: 0 }));
  let recordedRows = 0;
  responses.forEach(response => {
    const counts = responseCounts(response);
    if (counts.some(value => value !== null)) recordedRows++;
    counts.forEach((value, index) => {
      if (value === null) return;
      tallies[index].total += value;
      tallies[index].recorded++;
    });
  });
  if (!points.length && !recordedRows) return null;

  return <div className="nf-report-charts">
    {!!points.length && <section className="nf-report-chart">
      <h3>{areaTitle}</h3>
      <AreaChart points={points} unit={unit}/>
    </section>}
    {!!recordedRows && <div className="nf-report-response-column"><section className="nf-report-chart">
      <h3>Distribución de respuestas</h3>
      <ResponseChart tallies={tallies} recordedRows={recordedRows}/>
      <p className="nf-report-chart-note">Los porcentajes se calculan sobre los eventos registrados. La cobertura puede variar entre métricas.</p>
    </section>
      {showTaskBreakdown && <TaskResponseChart responses={responses}/>}
    </div>}
  </div>;
}

function AreaChart({ points, unit }) {
  const axes = points.map((_, index) => {
    const angle = 2 * Math.PI * index / points.length - Math.PI / 2;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const coordinate = (index, radius) => axes[index].map(direction => (100 + direction * radius).toFixed(2));
  const polygon = radii => radii.map((radius, index) => coordinate(index, radius).join(",")).join(" ");
  return <>
    {points.length >= 3 && <svg className="nf-report-radar" viewBox="0 0 200 200" aria-hidden="true">
      {[20, 40, 60, 80].map(radius => <polygon key={radius} points={polygon(points.map(() => radius))} fill="none" stroke="#cbd5e1"/>)}
      {axes.map((_, index) => {
        const [x, y] = coordinate(index, 80);
        return <line key={index} x1="100" y1="100" x2={x} y2={y} stroke="#cbd5e1"/>;
      })}
      <polygon points={polygon(points.map(({ value }) => value * .8))} fill="#dcd1fa" fillOpacity=".78" stroke="#6544aa" strokeWidth="2"/>
      {points.map(({ label, value }, index) => {
        const [x, y] = coordinate(index, 89);
        const [pointX, pointY] = coordinate(index, value * .8);
        return <g key={label}>
          <circle cx={pointX} cy={pointY} r="2.5" fill="#6544aa"/>
          <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill="#344054" fontSize="9" fontWeight="700">{index + 1}</text>
        </g>;
      })}
    </svg>}
    <ul className="nf-report-chart-legend">
      {points.map(({ label, value }, index) => <li key={label}>
        {points.length >= 3 && <span className="nf-report-chart-index">{index + 1}</span>}
        <span>{label}</span><b>{percent.format(value)}{unit}</b>
        {points.length < 3 && <span className="nf-report-chart-track"><span style={{ width: `${value}%` }}/></span>}
      </li>)}
    </ul>
  </>;
}

function ResponseChart({ tallies, recordedRows }) {
  const total = tallies.reduce((sum, row) => sum + row.total, 0);
  const circumference = 2 * Math.PI * 40;
  const showSeparators = tallies.filter(({ total }) => total > 0).length > 1;
  let offset = 0;
  return <>
    {total > 0 && <svg className="nf-report-donut" viewBox="0 0 110 110" aria-hidden="true">
      {tallies.map(({ total: value }, index) => {
        if (!value) return null;
        const length = circumference * value / total;
        const gap = showSeparators ? Math.min(1.3, length * .22) : 0;
        const segment = <circle key={index} cx="55" cy="55" r="40" fill="none" stroke={outcomes[index][1]}
          strokeWidth="20" strokeDasharray={`${length - gap} ${circumference}`} strokeDashoffset={-offset - gap / 2} transform="rotate(-90 55 55)"/>;
        offset += length;
        return segment;
      })}
      <text x="55" y="53" textAnchor="middle" fill="#14233b" fontSize="17" fontWeight="700">{percent.format(total)}</text>
      <text x="55" y="66" textAnchor="middle" fill="#475467" fontSize="8">eventos</text>
    </svg>}
    <ul className="nf-report-chart-legend">
      {tallies.map(({ total: value, recorded }, index) => <li key={outcomes[index][0]}>
        <span className="nf-report-chart-dot" style={{ backgroundColor: outcomes[index][1] }}/>
        <span>{outcomes[index][0]}{recorded > 0 && recorded < recordedRows && <small> ({recorded}/{recordedRows} registros)</small>}</span>
        <b>{recorded ? `${percent.format(value)}${total ? ` · ${percent.format(100 * value / total)}%` : ""}` : "Sin dato"}</b>
      </li>)}
    </ul>
  </>;
}

function TaskResponseChart({ responses }) {
  const tasks = responses.filter(({ taskLabel }) => taskLabel).map(response => {
    const counts = responseCounts(response);
    const correct = counts[0];
    const errors = counts.slice(1).reduce((sum, value) => sum + (value ?? 0), 0);
    return { label:response.taskLabel, counts, total:(correct ?? 0) + errors, correct, errors };
  });
  // A missing hit count prevents a meaningful comparison of response proportions.
  const ranked = tasks.filter(({ correct, errors }) => correct !== null && errors > 0)
    .sort((a, b) => b.errors / b.total - a.errors / a.total || b.errors - a.errors);
  const highlighted = ranked.slice(0, 4);
  if (!highlighted.length) return null;

  return <section className="nf-report-chart nf-report-task-chart">
    <h3>Respuestas por tarea</h3>
    <p className="nf-report-chart-note">Se destacan hasta cuatro tareas con mayor proporción de errores, omisiones, comisiones o falsas alarmas entre los eventos registrados. El guion indica una métrica sin registro.</p>
    <ul className="nf-report-task-list">
      {highlighted.map(({ label, counts, total }, index) => <li key={index} className="nf-report-task-row">
        <div className="nf-report-task-title"><strong>{label}</strong><span>{percent.format(total)} eventos</span></div>
        <div className="nf-report-task-bar" aria-hidden="true">
          {counts.map((value, i) => value > 0 && <span key={i} style={{ width:`${100 * value / total}%`, backgroundColor:outcomes[i][1] }}/>)}
        </div>
        <ul className="nf-report-task-counts">
          {counts.map((value, i) => <li key={outcomes[i][0]}>
            <span className="nf-report-chart-dot" style={{ backgroundColor:outcomes[i][1] }}/> {outcomes[i][0]} <b>{value === null ? "—" : percent.format(value)}</b>
          </li>)}
        </ul>
      </li>)}
    </ul>
  </section>;
}
