import { summarize } from './metrics.js';
export function tcx(r) {
  const iso = s => new Date(r.start + s * 1000).toISOString(); let m = 0;
  const pts = r.samples.map(([t, w, c, v, h]) => { m += (v || 0) / 3.6; return `<Trackpoint><Time>${iso(t)}</Time><DistanceMeters>${m.toFixed(1)}</DistanceMeters>${h ? `<HeartRateBpm><Value>${h}</Value></HeartRateBpm>` : ''}${c != null ? `<Cadence>${Math.min(254, c)}</Cadence>` : ''}${w != null ? `<Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Watts>${w}</Watts></TPX></Extensions>` : ''}</Trackpoint>`; }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>${iso(0)}</Id><Lap StartTime="${iso(0)}"><TotalTimeSeconds>${r.samples.length}</TotalTimeSeconds><DistanceMeters>${m.toFixed(1)}</DistanceMeters><Calories>${r.sum.kcal || 0}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>\n${pts}\n</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}
export const csv = r => ['secondes;watts;cadence;km_h;pouls', ...r.samples.map(s => s.map(x => x ?? '').join(';').replace(/\./g, ','))].join('\r\n');
// Relit une sauvegarde sans lui faire confiance : tout est converti et recalculé.
export function readBackup(text, profile) {
  const j = JSON.parse(text); if (j.app !== 'mon-velo' || !Array.isArray(j.rides)) throw new Error('Ce fichier n’est pas une sauvegarde de l’appli.');
  const num = x => x == null || !Number.isFinite(+x) ? null : +x;
  return j.rides.filter(r => Number.isFinite(+r.start) && Array.isArray(r.samples)).map(r => {
    const samples = r.samples.filter(Array.isArray).map(s => [0, 1, 2, 3, 4].map(i => num(s[i]))), feel = Math.min(5, Math.max(0, Math.round(+r.feel) || 0)), ftp = num(r.ftp) || profile.ftp;
    return { id: +r.start, start: +r.start, feel, ftp, workout: /^[a-z0-9]+$/.test(r.workout) ? r.workout : null, samples, sum: summarize(samples, { ...profile, ftp }, feel) };
  }).filter(r => r.samples.length);
}
