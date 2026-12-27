export const TAX_RATE = 0.20315
export const MAX_SEARCH_MONTHS = 100 * 12
export const MAX_ANNUAL_RATE_PERCENT = 200

const EPS = 1e-10
const RATE_EPS = 1e-14

export type AccumulationPoint = {
  year: number
  initial: number
  contributions: number
  gain: number
  total: number
}

export type WithdrawalPoint = {
  year: number
  invested: number
  cash: number
  investedReceived: number
  cashReceived: number
}

export type Duration = {
  months: number
  years: number
  remainMonths: number
}

export type CalcIssue =
  | 'invalid'
  | 'unreachable'
  | 'already_reached'
  | 'zero_period'
  | 'no_principal'

export function monthlyRateFromAnnualPercent(annualPercent: number): number {
  return annualPercent / 100 / 12
}

export function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0
  return value
}

export function futureValue(
  initial: number,
  monthly: number,
  months: number,
  monthlyRate: number,
): number {
  const pv = clampNonNegative(initial)
  const pmt = clampNonNegative(monthly)
  const n = Math.max(0, months)
  if (n === 0) return pv
  if (Math.abs(monthlyRate) < RATE_EPS) {
    return pv + pmt * n
  }
  const growth = (1 + monthlyRate) ** n
  return pv * growth + pmt * ((growth - 1) / monthlyRate)
}

export function principalTotal(initial: number, monthly: number, months: number): number {
  return clampNonNegative(initial) + clampNonNegative(monthly) * Math.max(0, months)
}

export function settleTax(total: number, principal: number, taxed: boolean) {
  const gain = total - principal
  const tax = taxed && gain > 0 ? gain * TAX_RATE : 0
  return {
    gain,
    tax,
    afterTax: total - tax,
    afterTaxGain: gain - tax,
  }
}

export function monthsToDuration(months: number): Duration {
  const safe = Math.max(0, months)
  const whole = Math.ceil(safe - 1e-9)
  return {
    months: safe,
    years: Math.floor(whole / 12),
    remainMonths: whole % 12,
  }
}

export function accumulationSeries(
  initial: number,
  monthly: number,
  years: number,
  annualRatePercent: number,
): AccumulationPoint[] {
  const horizon = Math.max(0, Math.round(years))
  const i = monthlyRateFromAnnualPercent(annualRatePercent)
  const points: AccumulationPoint[] = []
  for (let year = 0; year <= horizon; year += 1) {
    const months = year * 12
    const total = futureValue(initial, monthly, months, i)
    const contributions = clampNonNegative(monthly) * months
    const pv = clampNonNegative(initial)
    points.push({
      year,
      initial: pv,
      contributions,
      gain: total - pv - contributions,
      total,
    })
  }
  return points
}

export type AccumulateResult = {
  total: number
  initial: number
  contributions: number
  gain: number
  tax: number
  afterTax: number
  afterTaxGain: number
  series: AccumulationPoint[]
}

export function accumulate(params: {
  initial: number
  monthly: number
  years: number
  annualRatePercent: number
  taxed: boolean
}): AccumulateResult {
  const initial = clampNonNegative(params.initial)
  const monthly = clampNonNegative(params.monthly)
  const years = Math.max(0, params.years)
  const months = years * 12
  const total = futureValue(initial, monthly, months, monthlyRateFromAnnualPercent(params.annualRatePercent))
  const contributions = monthly * months
  const principal = initial + contributions
  const tax = settleTax(total, principal, params.taxed)
  return {
    total,
    initial,
    contributions,
    gain: tax.gain,
    tax: tax.tax,
    afterTax: tax.afterTax,
    afterTaxGain: tax.afterTaxGain,
    series: accumulationSeries(initial, monthly, years, params.annualRatePercent),
  }
}

function afterTaxFutureValue(
  initial: number,
  monthly: number,
  months: number,
  annualRatePercent: number,
  taxed: boolean,
): number {
  const total = futureValue(initial, monthly, months, monthlyRateFromAnnualPercent(annualRatePercent))
  return settleTax(total, principalTotal(initial, monthly, months), taxed).afterTax
}

export type SolveResult<T> =
  | { ok: true; value: T; note?: 'already_reached' | 'zero_rate_sufficient' }
  | { ok: false; reason: CalcIssue }

export function requiredMonthlyContribution(params: {
  target: number
  initial: number
  years: number
  annualRatePercent: number
  taxed: boolean
}): SolveResult<number> {
  const target = params.target
  const initial = clampNonNegative(params.initial)
  const years = params.years
  const months = years * 12
  if (!Number.isFinite(target) || target <= 0) return { ok: false, reason: 'invalid' }
  if (years <= 0 || months <= 0) {
    return afterTaxFutureValue(initial, 0, 0, params.annualRatePercent, params.taxed) + EPS >= target
      ? { ok: true, value: 0, note: 'already_reached' }
      : { ok: false, reason: 'zero_period' }
  }

  const withInitialOnly = afterTaxFutureValue(initial, 0, months, params.annualRatePercent, params.taxed)
  if (withInitialOnly + EPS >= target) {
    return { ok: true, value: 0, note: 'already_reached' }
  }

  if (!params.taxed) {
    const i = monthlyRateFromAnnualPercent(params.annualRatePercent)
    if (Math.abs(i) < RATE_EPS) {
      return { ok: true, value: (target - initial) / months }
    }
    const growth = (1 + i) ** months
    const annuity = (growth - 1) / i
    return { ok: true, value: (target - initial * growth) / annuity }
  }

  let lo = 0
  let hi = Math.max(target, 1)
  while (afterTaxFutureValue(initial, hi, months, params.annualRatePercent, true) < target && hi < 1e9) {
    hi *= 2
  }
  if (afterTaxFutureValue(initial, hi, months, params.annualRatePercent, true) < target) {
    return { ok: false, reason: 'unreachable' }
  }
  for (let step = 0; step < 80; step += 1) {
    const mid = (lo + hi) / 2
    if (afterTaxFutureValue(initial, mid, months, params.annualRatePercent, true) >= target) hi = mid
    else lo = mid
  }
  return { ok: true, value: hi }
}

export function monthsToTarget(params: {
  target: number
  initial: number
  monthly: number
  annualRatePercent: number
  taxed: boolean
}): SolveResult<Duration> {
  const target = params.target
  const initial = clampNonNegative(params.initial)
  const monthly = clampNonNegative(params.monthly)
  if (!Number.isFinite(target) || target <= 0) return { ok: false, reason: 'invalid' }

  const start = afterTaxFutureValue(initial, monthly, 0, params.annualRatePercent, params.taxed)
  if (start + EPS >= target) {
    return { ok: true, value: monthsToDuration(0), note: 'already_reached' }
  }
  if (initial <= 0 && monthly <= 0) return { ok: false, reason: 'no_principal' }

  const i = monthlyRateFromAnnualPercent(params.annualRatePercent)
  if (!params.taxed && Math.abs(i) < RATE_EPS) {
    if (monthly <= 0) return { ok: false, reason: 'unreachable' }
    return { ok: true, value: monthsToDuration((target - initial) / monthly) }
  }

  if (!params.taxed && monthly <= 0 && i <= 0) {
    return { ok: false, reason: 'unreachable' }
  }

  let found = -1
  for (let month = 1; month <= MAX_SEARCH_MONTHS; month += 1) {
    if (afterTaxFutureValue(initial, monthly, month, params.annualRatePercent, params.taxed) + EPS >= target) {
      found = month
      break
    }
  }
  if (found < 0) return { ok: false, reason: 'unreachable' }

  if (!params.taxed && monthly <= 0 && initial > 0 && i > 0) {
    const exact = Math.log(target / initial) / Math.log(1 + i)
    return { ok: true, value: monthsToDuration(exact) }
  }

  if (!params.taxed && i > 0) {
    const pmtOverI = monthly / i
    const numerator = target + pmtOverI
    const denominator = initial + pmtOverI
    if (denominator > 0 && numerator > 0) {
      const exact = Math.log(numerator / denominator) / Math.log(1 + i)
      if (Number.isFinite(exact) && exact >= 0) {
        return { ok: true, value: monthsToDuration(exact) }
      }
    }
  }

  return { ok: true, value: monthsToDuration(found) }
}

function bisectRate(
  evaluate: (annualPercent: number) => number,
  target: number,
  increasing: boolean,
): SolveResult<number> {
  const atZero = evaluate(0)
  if (increasing ? atZero + 1e-8 >= target : atZero - 1e-8 <= target) {
    return { ok: true, value: 0, note: 'zero_rate_sufficient' }
  }

  let hi = 1
  while (hi < MAX_ANNUAL_RATE_PERCENT) {
    const value = evaluate(hi)
    if (increasing ? value >= target : value <= target) break
    hi *= 2
  }
  hi = Math.min(hi, MAX_ANNUAL_RATE_PERCENT)
  const atHi = evaluate(hi)
  if (increasing ? atHi < target : atHi > target) {
    return { ok: false, reason: 'unreachable' }
  }

  let lo = 0
  for (let step = 0; step < 80; step += 1) {
    const mid = (lo + hi) / 2
    const value = evaluate(mid)
    if (increasing ? value >= target : value <= target) hi = mid
    else lo = mid
  }
  return { ok: true, value: hi }
}

export function requiredAnnualRate(params: {
  target: number
  initial: number
  monthly: number
  years: number
  taxed: boolean
}): SolveResult<number> {
  const target = params.target
  const initial = clampNonNegative(params.initial)
  const monthly = clampNonNegative(params.monthly)
  const years = params.years
  const months = years * 12
  if (!Number.isFinite(target) || target <= 0) return { ok: false, reason: 'invalid' }
  if (years <= 0 || months <= 0) {
    return initial + EPS >= target
      ? { ok: true, value: 0, note: 'already_reached' }
      : { ok: false, reason: 'zero_period' }
  }
  if (initial <= 0 && monthly <= 0) return { ok: false, reason: 'no_principal' }

  if (!params.taxed && monthly <= 0 && initial > 0) {
    if (initial + EPS >= target) return { ok: true, value: 0, note: 'already_reached' }
    const monthlyRate = (target / initial) ** (1 / months) - 1
    return { ok: true, value: monthlyRate * 12 * 100 }
  }

  return bisectRate(
    (rate) => afterTaxFutureValue(initial, monthly, months, rate, params.taxed),
    target,
    true,
  )
}

export function sustainableMonthlyWithdrawal(
  capital: number,
  years: number,
  annualRatePercent: number,
): number {
  const pv = clampNonNegative(capital)
  const months = Math.max(0, years) * 12
  if (pv <= 0 || months <= 0) return 0
  const i = monthlyRateFromAnnualPercent(annualRatePercent)
  if (Math.abs(i) < RATE_EPS) return pv / months
  const growth = (1 + i) ** months
  return (pv * i * growth) / (growth - 1)
}

export function requiredCapitalForWithdrawal(
  monthly: number,
  years: number,
  annualRatePercent: number,
): number {
  const pmt = clampNonNegative(monthly)
  const months = Math.max(0, years) * 12
  if (pmt <= 0 || months <= 0) return 0
  const i = monthlyRateFromAnnualPercent(annualRatePercent)
  if (Math.abs(i) < RATE_EPS) return pmt * months
  const growth = (1 + i) ** months
  return (pmt * (growth - 1)) / (i * growth)
}

export type LifetimeResult =
  | { ok: true; perpetual: true; cashMonths: number | null }
  | { ok: true; perpetual: false; duration: Duration; cashDuration: Duration | null; totalReceived: number }
  | { ok: false; reason: CalcIssue }

export function assetLifetime(
  capital: number,
  monthly: number,
  annualRatePercent: number,
): LifetimeResult {
  const pv = clampNonNegative(capital)
  const pmt = clampNonNegative(monthly)
  if (pmt <= 0) {
    return { ok: true, perpetual: true, cashMonths: null }
  }
  if (pv <= 0) {
    return {
      ok: true,
      perpetual: false,
      duration: monthsToDuration(0),
      cashDuration: monthsToDuration(0),
      totalReceived: 0,
    }
  }

  const cashMonths = pv / pmt
  const i = monthlyRateFromAnnualPercent(annualRatePercent)
  if (i > RATE_EPS && pmt <= pv * i + EPS) {
    return { ok: true, perpetual: true, cashMonths }
  }

  let months: number
  if (Math.abs(i) < RATE_EPS) {
    months = cashMonths
  } else {
    const ratio = pmt / (pmt - pv * i)
    months = Math.log(ratio) / Math.log(1 + i)
  }

  const duration = monthsToDuration(months)
  return {
    ok: true,
    perpetual: false,
    duration,
    cashDuration: monthsToDuration(cashMonths),
    totalReceived: pmt * duration.months,
  }
}

function endingBalance(capital: number, monthly: number, months: number, annualRatePercent: number): number {
  let balance = clampNonNegative(capital)
  const pmt = clampNonNegative(monthly)
  const i = monthlyRateFromAnnualPercent(annualRatePercent)
  for (let month = 0; month < months; month += 1) {
    balance = balance * (1 + i) - pmt
  }
  return balance
}

export function requiredWithdrawalRate(params: {
  capital: number
  monthly: number
  years: number
}): SolveResult<number> {
  const capital = clampNonNegative(params.capital)
  const monthly = clampNonNegative(params.monthly)
  const months = params.years * 12
  if (params.years <= 0 || months <= 0) return { ok: false, reason: 'zero_period' }
  if (monthly <= 0) return { ok: true, value: 0, note: 'zero_rate_sufficient' }
  if (capital <= 0) return { ok: false, reason: 'no_principal' }
  if (monthly * months <= capital + EPS) {
    return { ok: true, value: 0, note: 'zero_rate_sufficient' }
  }

  return bisectRate((rate) => endingBalance(capital, monthly, months, rate), 0, true)
}

function withdrawMonth(balance: number, monthly: number, monthlyRate: number): { balance: number; received: number } {
  if (balance <= EPS) return { balance: 0, received: 0 }
  const grown = balance * (1 + monthlyRate)
  if (grown <= monthly + EPS) {
    return { balance: 0, received: Math.max(0, grown) }
  }
  return { balance: grown - monthly, received: monthly }
}

export function withdrawalSeries(params: {
  capital: number
  monthly: number
  annualRatePercent: number
  years: number
}): WithdrawalPoint[] {
  const capital = clampNonNegative(params.capital)
  const monthly = clampNonNegative(params.monthly)
  const horizonYears = Math.max(0, params.years)
  const i = monthlyRateFromAnnualPercent(params.annualRatePercent)
  const points: WithdrawalPoint[] = [
    { year: 0, invested: capital, cash: capital, investedReceived: 0, cashReceived: 0 },
  ]

  let invested = capital
  let cash = capital
  let investedReceived = 0
  let cashReceived = 0
  const totalMonths = Math.ceil(horizonYears * 12 - 1e-9)

  for (let month = 1; month <= totalMonths; month += 1) {
    const investedStep = withdrawMonth(invested, monthly, i)
    const cashStep = withdrawMonth(cash, monthly, 0)
    invested = investedStep.balance
    cash = cashStep.balance
    investedReceived += investedStep.received
    cashReceived += cashStep.received
    if (month % 12 === 0 || month === totalMonths) {
      points.push({
        year: month / 12,
        invested,
        cash,
        investedReceived,
        cashReceived,
      })
    }
  }
  return points
}

export function withdrawalHorizonYears(params: {
  mode: 'monthly' | 'lifetime' | 'capital' | 'rate'
  years: number
  lifetime: LifetimeResult | null
}): number {
  if (params.mode === 'lifetime' && params.lifetime && params.lifetime.ok) {
    if (params.lifetime.perpetual) return 50
    return Math.max(1, Math.ceil(params.lifetime.duration.months / 12))
  }
  return Math.max(1, params.years)
}
