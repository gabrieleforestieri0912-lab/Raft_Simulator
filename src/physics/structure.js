// Resistenza strutturale della zattera: legature, carichi, fatica e rottura.
//
// Ogni coppia di pezzi adiacenti e' unita da una legatura:
//  - orizzontale (corde tra tronchi, chiodi tra assi, cinghie...): la sua
//    resistenza e' quella del piu' debole dei due pezzi (`lashing` in specs);
//  - verticale (pezzo appoggiato sopra un altro): resistenza di fissaggio del
//    pezzo superiore (`mount` in specs).
//
// Come si calcola il carico. Il corpo rigido fornisce per ogni pezzo la
// "domanda strutturale" S_i (forza) e tau_i (momento): cio' che il resto
// della zattera deve trasmettergli perche' segua il moto dell'insieme.
// Si fanno poi dei TAGLI, come nella teoria della trave:
//  - un taglio verticale tra due file di celle (x = k + 1/2 oppure
//    z = k + 1/2) separa la zattera in due parti; la forza che attraversa il
//    taglio e' la somma di S_i su una parte, il momento flettente la somma
//    dei momenti attorno al centro del taglio;
//  - il taglio si spartisce tra le legature che attraversa: il taglio puro
//    in parti uguali, la flessione come coppia di forze con braccio pari
//    all'altezza della sezione (flessione verticale: cresta sotto il centro
//    e cavi alle estremita' "spezzano la schiena") o alla sua larghezza
//    (flessione laterale e torsione).
// Un ponte di assi sopra i tronchi rende la sezione piu' alta: il braccio
// cresce e le legature soffrono meno, come nelle zattere vere.
//
// Danno. Oltre la resistenza la legatura cede in pochi decimi di secondo;
// tra il 45% e il 100% accumula fatica a ogni onda e puo' cedere col tempo.

const ckey = (x, l, z) => `${x},${l},${z}`;

/** Chiave stabile di una legatura (indipendente dal frammento). */
export const jointKey = (a, b) => (a.uid < b.uid ? `${a.uid}-${b.uid}` : `${b.uid}-${a.uid}`);

const FATIGUE_START = 0.45;
// Le legature non sono incastri rigidi: corde e chiodi lasciano snodare un
// poco i pezzi, che seguono l'onda e scaricano parte della flessione.
// In pratica allunga il braccio della coppia resistente (m).
const ARTICULATION = 1.2;
const LATERAL_SLACK = 0.4;
const LOAD_SMOOTH_TAU = 0.04; // s: filtra i picchi di un solo passo numerico

/**
 * Stato persistente delle legature durante una prova (sopravvive alla
 * divisione in frammenti).
 */
export function createJointState() {
  return new Map();
}

/** Legature che una zattera avrebbe (per la scheda progetto). */
export function countJoints(blocks) {
  const map = new Map(blocks.map((b) => [ckey(...b.cell), b]));
  let n = 0;
  let weakest = Infinity;
  for (const b of blocks) {
    const [x, l, z] = b.cell;
    for (const [dx, dl, dz] of [
      [1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ]) {
      const o = map.get(ckey(x + dx, l + dl, z + dz));
      if (!o) continue;
      n++;
      weakest = Math.min(weakest, dl ? o.spec.mount : Math.min(b.spec.lashing, o.spec.lashing));
    }
  }
  return { count: n, weakest: Number.isFinite(weakest) ? weakest : 0 };
}

export class Structure {
  /**
   * @param body       RaftBody del frammento
   * @param jointState Map condivisa chiave -> {damage, broken, load}
   */
  constructor(body, jointState) {
    this.body = body;
    this.jointState = jointState;
    this.joints = [];
    this.cuts = [];
    this.maxRatio = 0; // carico/resistenza massimo dell'ultimo passo
    this._build();
  }

  _build() {
    const blocks = this.body.blocks;
    const com = this.body.comLocal;
    const index = new Map();
    blocks.forEach((b, i) => index.set(ckey(...b.cell), i));
    this.index = index;

    blocks.forEach((a, i) => {
      const [x, l, z] = a.cell;
      for (const [axis, dx, dl, dz] of [
        ['x', 1, 0, 0],
        ['z', 0, 0, 1],
        ['y', 0, 1, 0],
      ]) {
        const j = index.get(ckey(x + dx, l + dl, z + dz));
        if (j === undefined) continue;
        const b = blocks[j];
        const key = jointKey(a, b);
        let st = this.jointState.get(key);
        if (!st) {
          st = { damage: 0, broken: false, load: 0, ratio: 0 };
          this.jointState.set(key, st);
        }
        if (st.broken) continue;
        let strength;
        let p;
        if (axis === 'y') {
          strength = b.spec.mount;
          p = [x, b.baseY, z];
        } else {
          strength = Math.min(a.spec.lashing, b.spec.lashing);
          const h = Math.min(a.spec.height, b.spec.height);
          p = [x + dx / 2, Math.max(a.baseY, b.baseY) + h / 2, z + dz / 2];
        }
        this.joints.push({
          i,
          j,
          axis,
          key,
          st,
          strength,
          p: [p[0] - com.x, p[1] - com.y, p[2] - com.z],
        });
      }
    });
    this._buildCuts();
  }

  /** Componenti connesse ignorando un insieme di legature. */
  _components(skip) {
    const n = this.body.blocks.length;
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (i) => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    for (const jt of this.joints) {
      if (skip && skip.has(jt)) continue;
      const a = find(jt.i);
      const b = find(jt.j);
      if (a !== b) parent[a] = b;
    }
    const comp = new Int32Array(n);
    for (let i = 0; i < n; i++) comp[i] = find(i);
    return comp;
  }

  _buildCuts() {
    const blocks = this.body.blocks;
    this.cuts = [];

    // Tagli verticali tra file di celle, per ciascun asse orizzontale.
    for (const axis of ['x', 'z']) {
      const ai = axis === 'x' ? 0 : 2;
      const groups = new Map();
      for (const jt of this.joints) {
        if (jt.axis !== axis) continue;
        const k = blocks[jt.i].cell[ai];
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(jt);
      }
      for (const group of groups.values()) {
        // Tolte le legature del taglio, ogni lato e' una componente connessa.
        const comp = this._components(new Set(group));
        const sub = new Map();
        for (const jt of group) {
          const c = comp[jt.i];
          if (!sub.has(c)) sub.set(c, []);
          sub.get(c).push(jt);
        }
        for (const [c, joints] of sub) {
          const side = [];
          for (let i = 0; i < blocks.length; i++) if (comp[i] === c) side.push(i);
          this.cuts.push(this._makeCut(axis, joints, Int32Array.from(side)));
        }
      }
    }

    // Legature verticali: la colonna sopra il giunto, alleggerita se il
    // pezzo superiore e' anche legato di fianco (il carico si ripartisce).
    for (const jt of this.joints) {
      if (jt.axis !== 'y') continue;
      const upper = blocks[jt.j];
      const [x, l, z] = upper.cell;
      const side = [];
      for (let lv = l; ; lv++) {
        const i = this.index.get(ckey(x, lv, z));
        if (i === undefined) break;
        side.push(i);
      }
      let lateral = 0;
      for (const o of this.joints) if (o.axis !== 'y' && (o.i === jt.j || o.j === jt.j)) lateral++;
      const cut = this._makeCut('y', [jt], Int32Array.from(side));
      cut.share = 1 + 0.5 * lateral;
      this.cuts.push(cut);
    }
  }

  _makeCut(axis, joints, side) {
    const o = [0, 0, 0];
    let minY = Infinity;
    let maxY = -Infinity;
    let minW = Infinity;
    let maxW = -Infinity;
    const wi = axis === 'x' ? 2 : 0;
    for (const jt of joints) {
      o[0] += jt.p[0];
      o[1] += jt.p[1];
      o[2] += jt.p[2];
      minY = Math.min(minY, jt.p[1]);
      maxY = Math.max(maxY, jt.p[1]);
      minW = Math.min(minW, jt.p[wi]);
      maxW = Math.max(maxW, jt.p[wi]);
    }
    o[0] /= joints.length;
    o[1] /= joints.length;
    o[2] /= joints.length;
    return {
      axis,
      joints,
      side,
      o,
      // Braccio della flessione verticale: profondita' della legatura
      // (~0.35 m su un solo strato) piu' la distanza tra gli strati legati.
      hEff: maxY - minY + 0.35 + ARTICULATION,
      // Braccio di flessione laterale e torsione: larghezza della sezione.
      wEff: maxW - minW + 0.8 + LATERAL_SLACK,
      share: 1,
    };
  }

  /**
   * Aggiorna carichi e danni. Restituisce le legature che hanno appena ceduto.
   */
  evaluate(dt, armed = true) {
    const { demandF, demandT } = this.body;
    const smooth = 1 - Math.exp(-dt / LOAD_SMOOTH_TAU);
    const broken = [];
    let maxRatio = 0;

    for (const cut of this.cuts) {
      let fx = 0;
      let fy = 0;
      let fz = 0;
      let tx = 0;
      let ty = 0;
      let tz = 0;
      for (let s = 0; s < cut.side.length; s++) {
        const i = cut.side[s] * 3;
        fx += demandF[i];
        fy += demandF[i + 1];
        fz += demandF[i + 2];
        tx += demandT[i];
        ty += demandT[i + 1];
        tz += demandT[i + 2];
      }
      // Momento attorno al centro del taglio: M = sum(tau) - o x F
      const [ox, oy, oz] = cut.o;
      const mx = tx - (oy * fz - oz * fy);
      const my = ty - (oz * fx - ox * fz);
      const mz = tz - (ox * fy - oy * fx);
      const n = cut.joints.length;
      const shear = Math.hypot(fx, fy, fz);
      let load;
      if (cut.axis === 'x') {
        load = shear / n + (2 * (Math.abs(mz) / cut.hEff + Math.hypot(mx, my) / cut.wEff)) / n;
      } else if (cut.axis === 'z') {
        load = shear / n + (2 * (Math.abs(mx) / cut.hEff + Math.hypot(mz, my) / cut.wEff)) / n;
      } else {
        load = (shear + Math.hypot(mx, mz) / 0.45 + Math.abs(my) / 0.6) / cut.share;
      }

      for (const jt of cut.joints) {
        const st = jt.st;
        if (st.broken) continue;
        st.load += (load - st.load) * smooth;
        const r = st.load / jt.strength;
        st.ratio = r;
        if (r > maxRatio) maxRatio = r;
        if (r >= 1) st.damage += dt * (3 + 20 * (r - 1));
        else if (r > FATIGUE_START) {
          const u = (r - FATIGUE_START) / (1 - FATIGUE_START);
          st.damage += dt * 0.06 * u * u * u;
        }
        if (!armed) st.damage = 0;
        if (st.damage >= 1) {
          st.broken = true;
          st.damage = 1;
          broken.push(jt);
        }
      }
    }
    this.maxRatio = maxRatio;
    return broken;
  }

  /** Gruppi di pezzi ancora uniti (indici locali del frammento). */
  fragments() {
    const intact = this.joints.filter((j) => !j.st.broken);
    const saved = this.joints;
    this.joints = intact;
    const comp = this._components(null);
    this.joints = saved;
    const groups = new Map();
    comp.forEach((c, i) => {
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(i);
    });
    return [...groups.values()];
  }

  /** Salute media delle legature (1 = intatte). */
  health() {
    if (!this.joints.length) return 1;
    let h = 0;
    for (const j of this.joints) h += j.st.broken ? 0 : 1 - j.st.damage;
    return h / this.joints.length;
  }
}
