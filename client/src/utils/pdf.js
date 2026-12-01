import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

const MARGIN = 14;
const WIDTH = 182;
const INK = [30, 41, 59];
const RED = [185, 28, 28];
const value = input => input === null || input === undefined || input === '' ? '-' : String(input);
const number = input => Number.isFinite(Number(input)) ? Number(input) : 0;
const rate = (runs, balls) => number(balls) > 0 ? (number(runs) * 100 / number(balls)).toFixed(2) : '0.00';
const date = input => input && !Number.isNaN(new Date(input).getTime())
  ? new Date(input).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

export function pdfFilename(name) {
  return `${String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().replace(/\s+/g, '_').slice(0, 120) || 'MyScore_Report'}.pdf`;
}

function report(title) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title, author: 'MyScore', subject: 'Cricket statistics' });
  let y = 24;

  function table(head, body, widths, options = {}) {
    autoTable(doc, {
      startY: y,
      margin: { top: 24, right: MARGIN, bottom: 20, left: MARGIN },
      tableWidth: WIDTH,
      theme: 'striped',
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.5, overflow: 'linebreak', valign: 'top', textColor: INK, lineColor: [226, 232, 240], lineWidth: 0.1 },
      headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: Object.fromEntries(widths.map((width, index) => [index, { cellWidth: width }])),
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      head,
      body,
      ...options
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  function section(label, columns, rows, widths) {
    table([
      [{ content: label, colSpan: columns.length, styles: { fillColor: RED, fontSize: 11 } }],
      columns
    ], rows.length ? rows : [[{ content: 'No records available.', colSpan: columns.length }]], widths);
  }

  function heading(text, subtitle) {
    table([], [[value(text)], [value(subtitle)]], [WIDTH], {
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 10, cellPadding: { top: 1, right: 0, bottom: 2, left: 0 }, textColor: INK, overflow: 'linebreak' },
      didParseCell: data => {
        if (data.row.index === 0) Object.assign(data.cell.styles, { fontSize: 20, fontStyle: 'bold' });
      }
    });
  }

  function finish() {
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...RED);
      doc.text('MyScore', MARGIN, 12);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK);
      doc.text(title, 196, 12, { align: 'right' });
      doc.setDrawColor(203, 213, 225);
      doc.line(MARGIN, 17, 196, 17);
      doc.line(MARGIN, 282, 196, 282);
      doc.setFontSize(8);
      doc.text('Generated from records on this device', MARGIN, 288);
      doc.text(`Page ${page} of ${pages}`, 196, 288, { align: 'right' });
    }
    return doc;
  }

  return { heading, section, table, finish, newPage: () => { doc.addPage(); y = 24; } };
}

export function buildMatchScorecardPDF(match, inn1State, inn2State, players = []) {
  if (!match || !inn1State) throw new Error('Load the match scorecard before exporting.');
  const names = new Map([...(match.team1?.players || []), ...(match.team2?.players || []), ...players].map(p => [p._id, p.name]));
  const name = id => names.get(id) || (id ? `Player ${id}` : 'Unknown player');
  const team1First = match.battingFirstTeamKey === 'team1';
  const teams = team1First ? [match.team1, match.team2] : [match.team2, match.team1];
  const pdf = report('Match scorecard');
  pdf.heading(`${match.team1?.name || 'Team 1'} vs ${match.team2?.name || 'Team 2'}`, `Match report | ${date(match.createdAt)}`);
  pdf.section('Match summary', ['Detail', 'Summary'], [
    ['Result', value(match.result?.summary || 'Match in progress')],
    ['Status', ({ innings1: 'First innings', innings2: 'Second innings', completed: 'Completed', abandoned: 'Abandoned' })[match.status] || value(match.status)],
    ['Rules', `${number(match.rules?.oversPerInnings)} overs per innings; last man bats alone: ${match.rules?.lastManBatsAlone ? 'Yes' : 'No'}`],
    ...[inn1State, inn2State].flatMap((state, index) => state ? [[value(teams[index]?.name), `${state.runs}/${state.wickets} (${state.oversText} overs)`]] : [])
  ], [38, 144]);

  [inn1State, inn2State].forEach((state, index) => {
    if (!state) return;
    if (index === 1) pdf.newPage();
    const label = `Innings ${index + 1}: ${value(teams[index]?.name)} - ${state.runs}/${state.wickets} (${state.oversText} overs)`;
    pdf.section(label, ['Batter', 'Dismissal / status', 'R', 'B', '4s', '6s', 'SR'], Array.from(state.batsmanStats.values(), b => [
      name(b.id), b.isOut ? value(b.dismissal?.type) : b.isDeclared ? 'Retired not out' : b.balls > 0 || b.runs > 0 ? 'Not out' : 'Did not bat',
      number(b.runs), number(b.balls), number(b.fours), number(b.sixes), rate(b.runs, b.balls)
    ]), [48, 49, 16, 16, 14, 14, 25]);
    pdf.section('Bowling', ['Bowler', 'Overs', 'M', 'R', 'W', 'Econ', 'Wd', 'NB'], Array.from(state.bowlerStats.values(), b => [
      name(b.id), value(b.oversText), number(b.maidens), number(b.runs), number(b.wickets), value(b.economy), number(b.wides), number(b.noBalls)
    ]), [57, 24, 14, 18, 14, 25, 15, 15]);
    const extras = state.extras || {};
    pdf.table([], [['Extras', `Total ${number(extras.total)} | Wides ${number(extras.wides)} | No-balls ${number(extras.noBalls)} | Byes ${number(extras.byes)} | Leg-byes ${number(extras.legByes)}`]], [28, 154]);
    if (state.fallOfWickets?.length) {
      pdf.section('Fall of wickets', ['Wicket', 'Score', 'Over', 'Dismissed batter'], state.fallOfWickets.map(w => [
        number(w.wicketNum), `${w.runs}/${w.wicketNum}`, value(w.oversText), name(w.batsmanId)
      ]), [22, 30, 25, 105]);
    }
  });
  return pdf.finish();
}

export function buildPlayerStatsPDF(player, stats) {
  if (!player || !stats) throw new Error('Load player statistics before exporting.');
  const { batting = {}, bowling = {}, matchLogs = [] } = stats;
  const pdf = report('Player career report');
  pdf.heading(value(player.name), `${player.role || 'Player'} | ${player.isGuest ? 'Guest' : 'Permanent player'}`);
  pdf.section('Career summary', ['Matches', 'Runs', 'Highest score', 'Wickets', 'Best bowling'], [[
    number(stats.totalMatches), number(batting.runs), number(batting.highestScore), number(bowling.wickets), value(bowling.bestFigures || '0/0')
  ]], [32, 32, 42, 32, 44]);
  pdf.section('Batting statistics', ['Statistic', 'Value', 'Statistic', 'Value'], [
    ['Innings', number(batting.innings), 'Runs', number(batting.runs)],
    ['Balls faced', number(batting.balls), 'Highest score', number(batting.highestScore)],
    ['Average', value(batting.average || '0.00'), 'Strike rate', value(batting.strikeRate || '0.00')],
    ['Fours', number(batting.fours), 'Sixes', number(batting.sixes)],
    ['Times out', number(batting.timesOut), '', '']
  ], [55, 36, 55, 36]);
  pdf.section('Bowling statistics', ['Statistic', 'Value', 'Statistic', 'Value'], [
    ['Innings', number(bowling.innings), 'Overs', value(bowling.oversText || '0.0')],
    ['Wickets', number(bowling.wickets), 'Runs conceded', number(bowling.runs)],
    ['Economy', value(bowling.economy || '0.00'), 'Average', value(bowling.average || '0.00')],
    ['Best figures', value(bowling.bestFigures || '0/0'), 'Maidens', number(bowling.maidens)]
  ], [55, 36, 55, 36]);
  if (matchLogs.length) pdf.newPage();
  pdf.section('Match history', ['Date', 'Opponent', 'Result', 'Batting\nR (B)', 'Bowling\nO-M-R-W', 'Econ'], matchLogs.map(log => [
    date(log.date), value(log.opponent), value(log.result),
    log.batting?.batted ? `${number(log.batting.runs)}${log.batting.isOut ? '' : '*'} (${number(log.batting.balls)})` : 'DNB',
    log.bowling?.bowled ? `${log.bowling.oversText}-${number(log.bowling.maidens)}-${number(log.bowling.runs)}-${number(log.bowling.wickets)}` : 'Did not bowl',
    log.bowling?.bowled ? value(log.bowling.economy) : '-'
  ]), [22, 40, 48, 22, 34, 16]);
  pdf.table([], [['Key', '* Not out; DNB: did not bat. Bowling: overs-maidens-runs-wickets. History includes saved matches in progress.']], [18, 164]);
  return pdf.finish();
}

export async function exportMatchScorecardPDF(match, inn1State, inn2State, players) {
  await buildMatchScorecardPDF(match, inn1State, inn2State, players).save(pdfFilename(`${match.team1?.name || 'Team1'}_vs_${match.team2?.name || 'Team2'}_Scorecard`), { returnPromise: true });
}

export async function exportPlayerStatsPDF(player, stats) {
  await buildPlayerStatsPDF(player, stats).save(pdfFilename(`${player.name}_Career_Stats`), { returnPromise: true });
}
