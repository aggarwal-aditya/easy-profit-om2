/* =====================================================================
 * Easy Profit — simulation engine, ported 1:1 from the original
 * obfuscated Java (VeryRandom, AeroSimulator, FlightLog).
 *
 * Goal: behaviour-identical results, including the exact random stream,
 * so a given seed reproduces the original program's numbers.
 * ===================================================================== */

/* ---------- Mersenne Twister MT19937 (matches VeryRandom) ---------- */
class MT19937 {
  constructor() {
    this.N = 624;
    this.M = 397;
    this.MATRIX_A = 0x9908b0df;
    this.UPPER_MASK = 0x80000000;
    this.LOWER_MASK = 0x7fffffff;
    this.mt = new Uint32Array(this.N);
    this.mti = this.N + 1;
  }
  // init_genrand
  _initGenrand(s) {
    this.mt[0] = s >>> 0;
    for (this.mti = 1; this.mti < this.N; this.mti++) {
      const prev = this.mt[this.mti - 1] ^ (this.mt[this.mti - 1] >>> 30);
      // 1812433253 * prev + mti  (32-bit unsigned)
      const lo = (prev & 0xffff) * 1812433253;
      const hi = ((prev >>> 16) * 1812433253) & 0xffff;
      this.mt[this.mti] = (((hi << 16) >>> 0) + lo + this.mti) >>> 0;
    }
  }
  // init_by_array
  initByArray(key) {
    this._initGenrand(19650218);
    let i = 1, j = 0;
    let k = Math.max(this.N, key.length);
    for (; k; k--) {
      const prev = this.mt[i - 1] ^ (this.mt[i - 1] >>> 30);
      // mt[i] = (mt[i] ^ (prev * 1664525)) + key[j] + j
      const m = this._mul32(prev, 1664525);
      this.mt[i] = (((this.mt[i] ^ m) >>> 0) + (key[j] >>> 0) + j) >>> 0;
      i++; j++;
      if (i >= this.N) { this.mt[0] = this.mt[this.N - 1]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (k = this.N - 1; k; k--) {
      const prev = this.mt[i - 1] ^ (this.mt[i - 1] >>> 30);
      const m = this._mul32(prev, 1566083941);
      this.mt[i] = (((this.mt[i] ^ m) >>> 0) - i) >>> 0;
      i++;
      if (i >= this.N) { this.mt[0] = this.mt[this.N - 1]; i = 1; }
    }
    this.mt[0] = 0x80000000;
  }
  _mul32(a, b) {
    // unsigned 32-bit multiply
    const aLo = a & 0xffff, aHi = a >>> 16;
    return (((aHi * b) << 16) + aLo * b) >>> 0;
  }
  genrandInt32() {
    let y;
    const mag01 = [0x0, this.MATRIX_A];
    if (this.mti >= this.N) {
      let kk;
      if (this.mti === this.N + 1) this._initGenrand(5489);
      for (kk = 0; kk < this.N - this.M; kk++) {
        y = ((this.mt[kk] & this.UPPER_MASK) | (this.mt[kk + 1] & this.LOWER_MASK)) >>> 0;
        this.mt[kk] = (this.mt[kk + this.M] ^ (y >>> 1) ^ mag01[y & 0x1]) >>> 0;
      }
      for (; kk < this.N - 1; kk++) {
        y = ((this.mt[kk] & this.UPPER_MASK) | (this.mt[kk + 1] & this.LOWER_MASK)) >>> 0;
        this.mt[kk] = (this.mt[kk + (this.M - this.N)] ^ (y >>> 1) ^ mag01[y & 0x1]) >>> 0;
      }
      y = ((this.mt[this.N - 1] & this.UPPER_MASK) | (this.mt[0] & this.LOWER_MASK)) >>> 0;
      this.mt[this.N - 1] = (this.mt[this.M - 1] ^ (y >>> 1) ^ mag01[y & 0x1]) >>> 0;
      this.mti = 0;
    }
    y = this.mt[this.mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
}

/* ---------- VeryRandom: Poisson + Gaussian demand (matches original) ---------- */
class VeryRandom {
  // original static seeds seed1..seed7
  static SEEDS = [291, 564, 837, 1110, 1383, 1656, 1929];
  constructor() {
    this.mt = new MT19937();
    this.hasSpare = false;
    this.spare = 0;
  }
  initRandomGenerator() { this.mt.initByArray(VeryRandom.SEEDS); }
  initByArray(arr) { this.mt.initByArray(arr); }

  // genrand_real1 equivalent: int32 * 1/(2^32-1)  -> (0,1]
  rand() { return this.mt.genrandInt32() * 2.3283064370807974e-10; }

  // poisson_vector: non-homogeneous Poisson arrival TIMES via thinning.
  // returns array where [0]=count, [1..count]=increasing arrival times in [0,n)
  poissonVector(lambda, n) {
    let d2 = 0.0;
    for (let i = 0; i < n; i++) if (lambda[i] > d2) d2 = lambda[i];
    let size = 10 * (Math.floor(d2) + 1);
    let arr = new Float64Array(size);
    let cap = size;
    let n4 = 1;
    let d3 = 0.0, d4 = 0.0;
    outer:
    while (d3 < n) {
      d3 = d4;
      let d5;
      do {
        const d7 = this.rand();
        d5 = this.rand();
        d3 -= (1.0 / d2) * Math.log(d7);
        if (d3 > n) continue outer; // exceeded horizon -> loop cond (d3<n) now false -> exit
      } while (!(d5 <= lambda[Math.floor(d3)] / d2));
      if (!(d3 < n)) continue;
      d4 = d3;
      if (n4 >= cap) { // grow
        const bigger = new Float64Array(cap * 2);
        bigger.set(arr.subarray(0, arr.length));
        arr = bigger; cap *= 2;
      }
      arr[n4] = d4;
      n4++;
    }
    arr[0] = n4 - 1;
    return arr;
  }

  // poisson_sequence: merge economy(0) + first-class(1) arrivals into a
  // time-ordered event stream with week-boundary markers (3).
  poissonSequence(ecoLambda, busLambda, weeks) {
    const eco = this.poissonVector(ecoLambda, weeks);
    const bus = this.poissonVector(busLambda, weeks);
    const seq = new Int32Array(weeks + eco[0] + bus[0] + 8);
    let i = 1, j = 1, week = 0, k = 0;
    const ecoCount = eco[0], busCount = bus[0];
    while (true) {
      if (i <= ecoCount && j <= busCount) {
        if (eco[i] < bus[j]) {
          while (Math.floor(eco[i]) > week) { seq[k++] = 3; week++; }
          seq[k++] = 0; i++;
        } else {
          while (Math.floor(bus[j]) > week) { seq[k++] = 3; week++; }
          seq[k++] = 1; j++;
        }
      } else if (i <= ecoCount) {
        while (Math.floor(eco[i]) > week) { seq[k++] = 3; week++; }
        seq[k++] = 0; i++;
      } else if (j <= busCount) {
        while (Math.floor(bus[j]) > week) { seq[k++] = 3; week++; }
        seq[k++] = 1; j++;
      } else {
        while (week < weeks) { seq[k++] = 3; week++; }
        break;
      }
    }
    return seq.subarray(0, k);
  }

  // polar Box-Muller gaussian with cached spare
  gaussian(mean, sd) {
    let result;
    if (this.hasSpare) {
      result = this.spare;
      this.hasSpare = false;
    } else {
      let v1, v2, s;
      do {
        v1 = 2.0 * this.rand() - 1.0;
        v2 = 2.0 * this.rand() - 1.0;
        s = v1 * v1 + v2 * v2;
      } while (s >= 1.0);
      const m = Math.sqrt(-2.0 * Math.log(s) / s);
      result = v1 * m;
      this.spare = v2 * m;
      this.hasSpare = true;
    }
    return mean + result * sd;
  }

  // normal_vector: draw total demand ~ N(mean,sd), spread over weeks by pattern
  normalVector(mean, sd, pattern, n) {
    const out = new Int32Array(n);
    let total = this.gaussian(mean, sd);
    for (let i = 0; i < n; i++) {
      let rem = 0.0;
      for (let t = i; t < n; t++) rem += pattern[t];
      if (rem === 0.0) break;
      const frac = pattern[i] / rem;
      out[i] = Math.round(total * frac);
      total -= out[i];
    }
    return out;
  }
}

/* ---------- FlightLog: records flights, aggregates by booking limit ---------- */
const FlightLog = {
  MAX_FLIGHTS: 500000,
  matrix: [],          // each: [K, ecoSold, ecoReq, fcSold, fcReq]
  flightsLoaded: 0,
  seats: 0, ecoCost: 0, fcCost: 0,
  memories: { 1: null, 2: null, 3: null }, // {comment, rows:[{k,avg,spread,loss}]}

  setValues(seats, ecoCost, fcCost) { this.seats = seats; this.ecoCost = ecoCost; this.fcCost = fcCost; },
  addFlight(K, ecoSold, ecoReq, fcSold, fcReq) {
    if (this.flightsLoaded > this.MAX_FLIGHTS) return;
    this.matrix[this.flightsLoaded++] = [K, ecoSold, ecoReq, fcSold, fcReq];
  },
  reset() { this.flightsLoaded = 0; this.matrix.length = 0; },

  protectedSeats(i) { return this.matrix[i][0]; },
  economySold(i) { return this.matrix[i][1]; },
  economyRequests(i) { return this.matrix[i][2]; },
  firstClassSold(i) { return this.matrix[i][3]; },
  firstClassRequests(i) { return this.matrix[i][4]; },
  flightRevenue(i) { return this.ecoCost * this.economySold(i) + this.fcCost * this.firstClassSold(i); },
  flightLoss(i) {
    return AeroSimulator.forgoneRevenue(this.seats, this.economySold(i), this.economyRequests(i),
      this.ecoCost, this.firstClassSold(i), this.firstClassRequests(i), this.fcCost);
  },
  averageRevenue() {
    let s = 0; for (let i = 0; i < this.flightsLoaded; i++) s += this.flightRevenue(i);
    return Math.trunc(s / this.flightsLoaded);
  },
  numberOfFlightsWithK(K) {
    let c = 0; for (let i = 0; i < this.flightsLoaded; i++) if (this.protectedSeats(i) === K) c++;
    return c;
  },
  averageRevenueK(K) {
    let s = 0, c = 0;
    for (let i = 0; i < this.flightsLoaded; i++) if (this.protectedSeats(i) === K) { s += this.flightRevenue(i); c++; }
    return c > 0 ? Math.trunc(s / c) : 0;
  },
  averageLossK(K) {
    let s = 0, c = 0;
    for (let i = 0; i < this.flightsLoaded; i++) if (this.protectedSeats(i) === K) { s += this.flightLoss(i); c++; }
    return c > 0 ? Math.trunc(s / c) : 0;
  },
  // percentile (percent) of |revenue - mean| for a given K
  spread(K, percent) {
    const arr = [];
    const avg = this.averageRevenueK(K);
    for (let i = 0; i < this.flightsLoaded; i++)
      if (this.protectedSeats(i) === K) arr.push(Math.abs(this.flightRevenue(i) - avg));
    arr.sort((a, b) => a - b);
    const idx = Math.trunc(this.numberOfFlightsWithK(K) * percent / 100);
    return arr[idx];
  },
};

/* ---------- AeroSimulator (matches original step/accept/forgone logic) ---------- */
class AeroSimulator {
  constructor(config) {
    this.weeksToSell = config.weeks;        // 15
    this.flightsForDynamicPoisson = config.flightsForDynamicPoisson; // 20
    this.flightRepetitions = 100;
    this.firstClassCost = config.firstClassCost; // 120
    this.economyCost = config.economyCost;       // 80
    this.seats = config.seats;                   // 100
    this.protectedSeats = config.protectedSeats; // default 20
    this.economyMean = config.economyMean; this.economyStdDev = config.economyStdDev;
    this.firstClassMean = config.firstClassMean; this.firstClassStdDev = config.firstClassStdDev;
    this.ecoLambda = config.ecoLambda.slice();   // length weeks
    this.busLambda = config.busLambda.slice();
    this.ecoPattern = config.ecoPattern.slice();
    this.busPattern = config.busPattern.slice();
    this.challenge = config.challenge || 1;

    this.protectedSeatsPerWeek = new Array(this.weeksToSell).fill(this.protectedSeats);
    this.totalFlights = 0;
    this.resetArrays();
    this.resetSimulation();
  }
  resetArrays() {
    const w = this.weeksToSell + 1;
    this.economyRequestsOnWeek = new Array(w).fill(0);
    this.firstClassRequestsOnWeek = new Array(w).fill(0);
    this.economySoldOnWeek = new Array(w).fill(0);
    this.firstClassSoldOnWeek = new Array(w).fill(0);
    this.protectedSeatsOnWeek = new Array(w).fill(-1);
  }
  economyParameters() { return this.challenge === 3 ? this.ecoPattern : this.ecoLambda; }
  firstClassParameters() { return this.challenge === 3 ? this.busPattern : this.busLambda; }

  resetSimulation() {
    this.currentWeek = 0;
    this.soldFlights = 0;
    this.economyRequests = 0; this.firstClassRequests = 0;
    this.economySold = 0; this.firstClassSold = 0;
    this.revenue = 0; this.loss = 0; this.maxRevenue = 0; this.weeklyRevenue = 0;
    this.economySoldThisWeek = 0; this.firstClassSoldThisWeek = 0;
    this.economyRequestsThisWeek = 0; this.firstClassRequestsThisWeek = 0;
    this.thisWeekProtectedSeats = this.protectedSeats;
    this.rng = new VeryRandom();
    this.rng.initRandomGenerator();
    this.generatePassengerRequests();
    FlightLog.reset();
    this.resetArrays();
  }
  generatePassengerRequests() {
    if (this.challenge === 3) {
      this.gaussEco = this.rng.normalVector(this.economyMean, this.economyStdDev, this.ecoPattern, this.weeksToSell);
      this.gaussBus = this.rng.normalVector(this.firstClassMean, this.firstClassStdDev, this.busPattern, this.weeksToSell);
    } else {
      this.seq = this.rng.poissonSequence(this.ecoLambda, this.busLambda, this.weeksToSell);
      this.seqIdx = 0;
    }
  }
  // economy acceptance: economySold + max(fcSold, protected) < seats
  _acceptEconomy() {
    const n = this.firstClassSold > this.thisWeekProtectedSeats ? this.firstClassSold : this.thisWeekProtectedSeats;
    return this.economySold + n < this.seats;
  }
  // first-class acceptance: total < seats
  _acceptFirstClass() { return this.economySold + this.firstClassSold < this.seats; }

  step() {
    this.currentWeek++;
    if (this.currentWeek === this.weeksToSell + 1) this._rolloverNewFlight();
    this.economyRequestsThisWeek = 0;
    this.firstClassRequestsThisWeek = 0;
    const requests = [];
    // per-week protected seats now honoured in every challenge (uniform weeks ==
    // single static limit, so this is numerically identical to the old ch1/ch3 path)
    this.thisWeekProtectedSeats = this.protectedSeatsPerWeek[this.currentWeek - 1];

    if (this.challenge !== 3) {
      while (true) {
        const n = this.seq[this.seqIdx++];
        if (n === 3) break;
        if (n === 0) { requests.push('e'); this.economyRequestsThisWeek++; }
        else if (n === 1) { requests.push('f'); this.firstClassRequestsThisWeek++; }
      }
    } else {
      let ne = this.gaussEco[this.currentWeek - 1];
      let nf = this.gaussBus[this.currentWeek - 1];
      if (ne < 0) ne = 0;
      if (nf < 0) nf = 0;
      this.economyRequestsThisWeek += ne;
      this.firstClassRequestsThisWeek += nf;
      for (let x = 0; x < ne; x++) requests.push('e');
      for (let x = 0; x < nf; x++) requests.push('f');
    }
    this.economyRequests += this.economyRequestsThisWeek;
    this.firstClassRequests += this.firstClassRequestsThisWeek;
    this.economySoldThisWeek = 0; this.firstClassSoldThisWeek = 0;
    for (let x = 0; x < requests.length; x++) {
      if (requests[x] === 'e' && this._acceptEconomy()) { this.economySold++; this.economySoldThisWeek++; }
      else if (requests[x] === 'f' && this._acceptFirstClass()) { this.firstClassSold++; this.firstClassSoldThisWeek++; }
    }
    const cw = this.currentWeek;
    this.economyRequestsOnWeek[cw] = this.economyRequests;
    this.firstClassRequestsOnWeek[cw] = this.firstClassRequests;
    this.economySoldOnWeek[cw] = this.economySold;
    this.firstClassSoldOnWeek[cw] = this.firstClassSold;
    this.protectedSeatsOnWeek[cw] = this.thisWeekProtectedSeats;
    this.weeklyRevenue = this.economySoldThisWeek * this.economyCost + this.firstClassSoldThisWeek * this.firstClassCost;
    this.revenue = this.economySold * this.economyCost + this.firstClassSold * this.firstClassCost;
    this.loss = this._forgone();
    this.maxRevenue = this.revenue + this.loss;
  }
  _rolloverNewFlight() {
    this.currentWeek = 1;
    this.economyRequests = 0; this.firstClassRequests = 0;
    this.economySold = 0; this.firstClassSold = 0;
    this.resetArrays();
    this.generatePassengerRequests();
  }
  _forgone() {
    return AeroSimulator.forgoneRevenue(this.seats, this.economySold, this.economyRequests,
      this.economyCost, this.firstClassSold, this.firstClassRequests, this.firstClassCost);
  }
  static forgoneRevenue(seats, ecoSold, ecoReq, ecoCost, fcSold, fcReq, fcCost) {
    const empty = seats - ecoSold - fcSold;
    const ecoTurned = ecoReq - ecoSold;
    const fcTurned = fcReq - fcSold;
    if (empty === 0) {
      return fcTurned < (seats - fcSold) ? fcTurned * (fcCost - ecoCost) : (seats - fcSold) * (fcCost - ecoCost);
    } else {
      return ecoTurned < empty ? ecoTurned * ecoCost : empty * ecoCost;
    }
  }

  // run one complete flight (all weeks); records into FlightLog at the end
  flight() {
    do { this._oneStepInternal(); } while (this.currentWeek !== this.weeksToSell);
    this.totalFlights++;
  }
  _oneStepInternal() {
    this.step();
    if (this.currentWeek === this.weeksToSell) {
      this.soldFlights++;
      FlightLog.setValues(this.seats, this.economyCost, this.firstClassCost);
      FlightLog.addFlight(this.protectedSeats, this.economySold, this.economyRequests,
        this.firstClassSold, this.firstClassRequests);
    }
  }
  // advance one week; records flight if week completes
  oneStep() {
    this.step();
    if (this.currentWeek === this.weeksToSell) {
      this.soldFlights++;
      FlightLog.setValues(this.seats, this.economyCost, this.firstClassCost);
      FlightLog.addFlight(this.protectedSeats, this.economySold, this.economyRequests,
        this.firstClassSold, this.firstClassRequests);
      this.totalFlights++;
    }
  }
  flightRepetition() {
    this.soldFlights = 0;
    while (this.soldFlights < this.flightRepetitions) this.flight();
  }
  // sweep booking limit: protected seats 0..seats, flightRepetition each
  kSpan(reps) {
    const saved = this.flightRepetitions;
    if (reps) this.flightRepetitions = reps;
    for (let k = 0; k <= this.seats; k++) {
      this.protectedSeats = k;
      for (let w = 0; w < this.weeksToSell; w++) this.protectedSeatsPerWeek[w] = k; // uniform sweep
      this.flightRepetition();
    }
    this.flightRepetitions = saved;
  }
  // set a single booking limit on all weeks (used by the single-limit control)
  setUniformProtected(prot) {
    this.protectedSeats = prot;
    for (let w = 0; w < this.weeksToSell; w++) this.protectedSeatsPerWeek[w] = prot;
  }
}

if (typeof module !== 'undefined') module.exports = { MT19937, VeryRandom, FlightLog, AeroSimulator };
