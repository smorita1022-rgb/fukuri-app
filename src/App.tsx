import { useMemo, useState } from 'react'
import { AccumulationChart, WithdrawalChart } from './components/Charts'
import { NumberField } from './components/NumberField'
import {
  accumulate,
  assetLifetime,
  monthsToTarget,
  requiredAnnualRate,
  requiredCapitalForWithdrawal,
  requiredMonthlyContribution,
  requiredWithdrawalRate,
  sustainableMonthlyWithdrawal,
  monthsToDuration,
  withdrawalHorizonYears,
  withdrawalSeries,
  type CalcIssue,
} from './lib/finance'
import { formatDuration, formatManYen, formatPercent } from './lib/format'

type Section = 'save' | 'withdraw'
type SaveMode = 'future' | 'monthly' | 'period' | 'rate'
type WithdrawMode = 'monthly' | 'lifetime' | 'capital' | 'rate'
type Preset = 'monthly' | 'lump' | 'both'

const SAVE_MODES: { id: SaveMode; label: string }[] = [
  { id: 'future', label: '将来の総額を計算' },
  { id: 'monthly', label: '必要な毎月積立額を逆算' },
  { id: 'period', label: '目標までの期間を逆算' },
  { id: 'rate', label: '必要な利回りを逆算' },
]

const WITHDRAW_MODES: { id: WithdrawMode; label: string }[] = [
  { id: 'monthly', label: '毎月いくら使えるか' },
  { id: 'lifetime', label: '何年もつか（資産寿命）' },
  { id: 'capital', label: '必要な資金を逆算' },
  { id: 'rate', label: '必要な利回りを逆算' },
]

function issueMessage(reason: CalcIssue): string {
  switch (reason) {
    case 'already_reached':
      return '目標はすでに達成されています。'
    case 'unreachable':
      return 'この条件では目標に到達しません。期間・積立額・利回りを見直してください。'
    case 'zero_period':
      return '運用期間を1年以上にしてください。'
    case 'no_principal':
      return '初期投資額または毎月の積立額を入力してください。'
    default:
      return '目標金額を0より大きい値で入力してください。'
  }
}

export default function App() {
  const [section, setSection] = useState<Section>('save')
  const [saveMode, setSaveMode] = useState<SaveMode>('future')
  const [withdrawMode, setWithdrawMode] = useState<WithdrawMode>('monthly')
  const [taxed, setTaxed] = useState(false)
  const [showSaveTable, setShowSaveTable] = useState(false)
  const [showWithdrawTable, setShowWithdrawTable] = useState(false)

  const [initial, setInitial] = useState(100)
  const [monthly, setMonthly] = useState(3)
  const [years, setYears] = useState(20)
  const [rate, setRate] = useState(3)
  const [target, setTarget] = useState(2000)

  const [capital, setCapital] = useState(3000)
  const [withdrawYears, setWithdrawYears] = useState(25)
  const [withdrawRate, setWithdrawRate] = useState(3)
  const [withdrawMonthly, setWithdrawMonthly] = useState(10)

  const activePreset: Preset | null =
    initial === 0 && monthly > 0 ? 'monthly' : monthly === 0 && initial > 0 ? 'lump' : initial > 0 && monthly > 0 ? 'both' : null

  const applyPreset = (next: Preset) => {
    if (next === 'monthly') {
      setInitial(0)
      if (monthly === 0) setMonthly(3)
    } else if (next === 'lump') {
      setMonthly(0)
      if (initial === 0) setInitial(100)
    } else {
      if (initial === 0) setInitial(100)
      if (monthly === 0) setMonthly(3)
    }
  }

  const saveFuture = useMemo(
    () => accumulate({ initial, monthly, years, annualRatePercent: rate, taxed }),
    [initial, monthly, years, rate, taxed],
  )

  const saveMonthly = useMemo(
    () => requiredMonthlyContribution({ target, initial, years, annualRatePercent: rate, taxed }),
    [target, initial, years, rate, taxed],
  )

  const savePeriod = useMemo(
    () => monthsToTarget({ target, initial, monthly, annualRatePercent: rate, taxed }),
    [target, initial, monthly, rate, taxed],
  )

  const saveRate = useMemo(
    () => requiredAnnualRate({ target, initial, monthly, years, taxed }),
    [target, initial, monthly, years, taxed],
  )

  const chartYears = useMemo(() => {
    if (saveMode === 'period' && savePeriod.ok) {
      return Math.max(1, Math.ceil(savePeriod.value.months / 12))
    }
    return Math.max(1, years)
  }, [saveMode, savePeriod, years])

  const chartMonthly = saveMode === 'monthly' && saveMonthly.ok ? saveMonthly.value : monthly
  const chartRate = saveMode === 'rate' && saveRate.ok ? saveRate.value : rate
  const saveSeries = useMemo(
    () => accumulate({ initial, monthly: chartMonthly, years: chartYears, annualRatePercent: chartRate, taxed }).series,
    [initial, chartMonthly, chartYears, chartRate, taxed],
  )

  const usableTotal = taxed ? saveFuture.afterTax : saveFuture.total

  const withdrawMonthlyResult = useMemo(
    () => sustainableMonthlyWithdrawal(capital, withdrawYears, withdrawRate),
    [capital, withdrawYears, withdrawRate],
  )
  const cashMonthly = withdrawYears > 0 ? capital / (withdrawYears * 12) : 0

  const lifetime = useMemo(
    () => assetLifetime(capital, withdrawMonthly, withdrawRate),
    [capital, withdrawMonthly, withdrawRate],
  )

  const neededCapital = useMemo(
    () => requiredCapitalForWithdrawal(withdrawMonthly, withdrawYears, withdrawRate),
    [withdrawMonthly, withdrawYears, withdrawRate],
  )

  const neededWithdrawRate = useMemo(
    () => requiredWithdrawalRate({ capital, monthly: withdrawMonthly, years: withdrawYears }),
    [capital, withdrawMonthly, withdrawYears],
  )

  const withdrawChartMonthly =
    withdrawMode === 'monthly' ? withdrawMonthlyResult : withdrawMonthly
  const withdrawChartRate =
    withdrawMode === 'rate' && neededWithdrawRate.ok ? neededWithdrawRate.value : withdrawRate
  const withdrawChartCapital =
    withdrawMode === 'capital' ? neededCapital : capital
  const withdrawChartYears = withdrawalHorizonYears({
    mode: withdrawMode,
    years: withdrawYears,
    lifetime: withdrawMode === 'lifetime' ? lifetime : null,
  })

  const withdrawPoints = useMemo(
    () =>
      withdrawalSeries({
        capital: withdrawChartCapital,
        monthly: withdrawChartMonthly,
        annualRatePercent: withdrawChartRate,
        years: withdrawChartYears,
      }),
    [withdrawChartCapital, withdrawChartMonthly, withdrawChartRate, withdrawChartYears],
  )

  const handoff = () => {
    const amount = Number(usableTotal.toFixed(2))
    setCapital(amount)
    setSection('withdraw')
    setWithdrawMode('monthly')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="page">
      <header className="hero">
        <p className="eyebrow">資産形成と取り崩しの試算</p>
        <h1>複利・取り崩しシミュレーター</h1>
        <p className="lead">
          毎月積立・一括投資・その組み合わせから将来額を計算し、貯めた資産を運用しながら取り崩す場合の受取額や資産寿命まで確認できます。
        </p>
      </header>

      <div className="section-switch" role="tablist" aria-label="計算の種類">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'save'}
          className={section === 'save' ? 'is-active' : ''}
          onClick={() => setSection('save')}
        >
          貯める・増やす
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'withdraw'}
          className={section === 'withdraw' ? 'is-active' : ''}
          onClick={() => setSection('withdraw')}
        >
          資産を取り崩す
        </button>
      </div>

      {section === 'save' ? (
        <>
          <div className="mode-tabs" role="tablist" aria-label="積立計算のモード">
            {SAVE_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={saveMode === mode.id}
                className={saveMode === mode.id ? 'is-active' : ''}
                onClick={() => setSaveMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="preset-row">
            <span>入力のしかた</span>
            <button type="button" className={activePreset === 'monthly' ? 'is-active' : ''} onClick={() => applyPreset('monthly')}>
              毎月のみ
            </button>
            <button type="button" className={activePreset === 'lump' ? 'is-active' : ''} onClick={() => applyPreset('lump')}>
              一括のみ
            </button>
            <button type="button" className={activePreset === 'both' ? 'is-active' : ''} onClick={() => applyPreset('both')}>
              両方込み
            </button>
          </div>

          <div className="panel-grid">
            <section className="card">
              <h2>条件を入力</h2>
              {(saveMode === 'monthly' || saveMode === 'period' || saveMode === 'rate') && (
                <NumberField label="目標金額" unit="万円" value={target} min={0} max={100000} sliderMax={5000} step={50} onChange={setTarget} />
              )}
              {(saveMode === 'future' || saveMode === 'monthly' || saveMode === 'period' || saveMode === 'rate') && (
                <NumberField label="初期投資額" unit="万円" value={initial} min={0} max={100000} sliderMax={1000} step={10} onChange={setInitial} />
              )}
              {(saveMode === 'future' || saveMode === 'period' || saveMode === 'rate') && (
                <NumberField label="毎月の積立額" unit="万円" value={monthly} min={0} max={1000} sliderMax={30} step={0.5} onChange={setMonthly} />
              )}
              {(saveMode === 'future' || saveMode === 'monthly' || saveMode === 'rate') && (
                <NumberField label="運用期間" unit="年" value={years} min={1} max={80} sliderMax={50} step={1} integer onChange={setYears} />
              )}
              {(saveMode === 'future' || saveMode === 'monthly' || saveMode === 'period') && (
                <NumberField label="想定利回り" unit="年率" value={rate} min={0} max={30} sliderMax={15} step={0.1} onChange={setRate} />
              )}

              <fieldset className="tax-toggle">
                <legend>税金の考慮</legend>
                <label>
                  <input type="radio" name="tax" checked={!taxed} onChange={() => setTaxed(false)} />
                  非課税・NISA
                </label>
                <label>
                  <input type="radio" name="tax" checked={taxed} onChange={() => setTaxed(true)} />
                  運用益に20.315%課税
                </label>
              </fieldset>
            </section>

            <section className="card result-card">
              <h2>試算結果</h2>
              {saveMode === 'future' && (
                <>
                  <p className="result-label">{taxed ? '税引後の運用総額' : '将来の運用総額'}</p>
                  <p className="result-hero">
                    {formatManYen(usableTotal)}
                    <span>万円</span>
                  </p>
                  <dl className="result-list">
                    <div><dt>初期投資額</dt><dd>{formatManYen(saveFuture.initial)}万円</dd></div>
                    <div><dt>積立元本合計</dt><dd>{formatManYen(saveFuture.contributions)}万円</dd></div>
                    <div><dt>運用益</dt><dd>{formatManYen(taxed ? saveFuture.afterTaxGain : saveFuture.gain)}万円</dd></div>
                    {taxed && (
                      <>
                        <div><dt>税引前総額</dt><dd>{formatManYen(saveFuture.total)}万円</dd></div>
                        <div><dt>税額</dt><dd>{formatManYen(saveFuture.tax)}万円</dd></div>
                      </>
                    )}
                  </dl>
                  <button type="button" className="handoff" onClick={handoff}>
                    この金額を取り崩し計算へ引き継ぐ
                  </button>
                  <p className="handoff-note">引き継ぐ金額：{formatManYen(usableTotal)}万円</p>
                </>
              )}

              {saveMode === 'monthly' && (
                saveMonthly.ok ? (
                  <>
                    <p className="result-label">毎月の必要積立額</p>
                    <p className="result-hero">
                      {formatManYen(saveMonthly.value)}
                      <span>万円</span>
                    </p>
                    <dl className="result-list">
                      <div><dt>目標金額</dt><dd>{formatManYen(target)}万円</dd></div>
                      <div><dt>初期投資額</dt><dd>{formatManYen(initial)}万円</dd></div>
                      <div><dt>積立期間</dt><dd>{years}年</dd></div>
                    </dl>
                    {saveMonthly.note === 'already_reached' && (
                      <p className="note">初期投資額の運用だけで目標に届くため、毎月の積立は不要です。</p>
                    )}
                  </>
                ) : (
                  <p className="note">{issueMessage(saveMonthly.reason)}</p>
                )
              )}

              {saveMode === 'period' && (
                savePeriod.ok ? (
                  <>
                    <p className="result-label">目標までの必要期間</p>
                    <p className="result-hero duration">
                      {formatDuration(savePeriod.value.years, savePeriod.value.remainMonths)}
                    </p>
                    <dl className="result-list">
                      <div><dt>目標金額</dt><dd>{formatManYen(target)}万円</dd></div>
                      <div><dt>初期投資額</dt><dd>{formatManYen(initial)}万円</dd></div>
                      <div><dt>毎月の積立額</dt><dd>{formatManYen(monthly)}万円</dd></div>
                    </dl>
                    {savePeriod.note === 'already_reached' && (
                      <p className="note">現在の資産だけで目標に達しています。</p>
                    )}
                  </>
                ) : (
                  <p className="note">{issueMessage(savePeriod.reason)}</p>
                )
              )}

              {saveMode === 'rate' && (
                saveRate.ok ? (
                  <>
                    <p className="result-label">必要な年利回り</p>
                    <p className="result-hero">
                      {formatPercent(saveRate.value)}
                      <span>%</span>
                    </p>
                    <dl className="result-list">
                      <div><dt>目標金額</dt><dd>{formatManYen(target)}万円</dd></div>
                      <div><dt>毎月の積立額</dt><dd>{formatManYen(monthly)}万円</dd></div>
                      <div><dt>運用期間</dt><dd>{years}年</dd></div>
                    </dl>
                    {saveRate.note === 'zero_rate_sufficient' && (
                      <p className="note">利回り0%でも、積立と初期投資だけで目標に届きます。</p>
                    )}
                  </>
                ) : (
                  <p className="note">{issueMessage(saveRate.reason)}</p>
                )
              )}
            </section>
          </div>

          <section className="card chart-card">
            <h2>資産の推移</h2>
            <p className="card-lead">初期投資額・積立元本・運用益の積み上がりです。{taxed ? 'グラフは税引前の運用残高を示します。' : ''}</p>
            <AccumulationChart data={saveSeries} />
            <button type="button" className="ghost" onClick={() => setShowSaveTable((open) => !open)}>
              {showSaveTable ? '年ごとの推移表を閉じる' : '年ごとの推移表を開く'}
            </button>
            {showSaveTable && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>年</th>
                      <th>初期投資額</th>
                      <th>積立元本</th>
                      <th>運用益</th>
                      <th>合計</th>
                    </tr>
                  </thead>
                  <tbody>
                    {saveSeries.map((row) => (
                      <tr key={row.year}>
                        <td>{row.year}年</td>
                        <td>{formatManYen(row.initial)}</td>
                        <td>{formatManYen(row.contributions)}</td>
                        <td>{formatManYen(row.gain)}</td>
                        <td>{formatManYen(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <div className="mode-tabs" role="tablist" aria-label="取り崩し計算のモード">
            {WITHDRAW_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={withdrawMode === mode.id}
                className={withdrawMode === mode.id ? 'is-active' : ''}
                onClick={() => setWithdrawMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="panel-grid">
            <section className="card">
              <h2>条件を入力</h2>
              {(withdrawMode === 'monthly' || withdrawMode === 'lifetime' || withdrawMode === 'rate') && (
                <NumberField label="資金" unit="万円" value={capital} min={0} max={100000} sliderMax={5000} step={50} onChange={setCapital} />
              )}
              {(withdrawMode === 'lifetime' || withdrawMode === 'capital' || withdrawMode === 'rate') && (
                <NumberField label="毎月の取り崩し額" unit="万円" value={withdrawMonthly} min={0} max={1000} sliderMax={50} step={0.5} onChange={setWithdrawMonthly} />
              )}
              {(withdrawMode === 'monthly' || withdrawMode === 'capital' || withdrawMode === 'rate') && (
                <NumberField label="受取期間" unit="年" value={withdrawYears} min={1} max={80} sliderMax={50} step={1} integer onChange={setWithdrawYears} />
              )}
              {(withdrawMode === 'monthly' || withdrawMode === 'lifetime' || withdrawMode === 'capital') && (
                <NumberField label="想定利回り" unit="年率" value={withdrawRate} min={0} max={30} sliderMax={15} step={0.1} onChange={setWithdrawRate} />
              )}
            </section>

            <section className="card result-card">
              <h2>試算結果</h2>
              {withdrawMode === 'monthly' && (
                <>
                  <p className="result-label">使い切るまで毎月受け取れる金額</p>
                  <p className="result-hero">
                    {formatManYen(withdrawMonthlyResult)}
                    <span>万円</span>
                  </p>
                  <dl className="result-list">
                    <div><dt>総受取額</dt><dd>{formatManYen(withdrawMonthlyResult * withdrawYears * 12)}万円</dd></div>
                    <div><dt>運用しない場合の毎月額</dt><dd>{formatManYen(cashMonthly)}万円</dd></div>
                    <div><dt>運用による上乗せ</dt><dd>{formatManYen(withdrawMonthlyResult - cashMonthly)}万円 / 月</dd></div>
                  </dl>
                </>
              )}

              {withdrawMode === 'lifetime' && lifetime.ok && lifetime.perpetual && (
                <>
                  <p className="result-label">資産寿命</p>
                  <p className="result-hero duration">資産は減らずに永続します</p>
                  <dl className="result-list">
                    <div><dt>毎月の取り崩し額</dt><dd>{formatManYen(withdrawMonthly)}万円</dd></div>
                    <div>
                      <dt>運用しない場合の期間</dt>
                      <dd>
                        {lifetime.cashMonths === null
                          ? '取り崩しがないため比較できません'
                          : formatDuration(
                              monthsToDuration(lifetime.cashMonths).years,
                              monthsToDuration(lifetime.cashMonths).remainMonths,
                            )}
                      </dd>
                    </div>
                  </dl>
                  <p className="note">毎月の運用益が取り崩し額以上のため、残高は減りません。</p>
                </>
              )}

              {withdrawMode === 'lifetime' && lifetime.ok && !lifetime.perpetual && (
                <>
                  <p className="result-label">資産がもつ期間</p>
                  <p className="result-hero duration">
                    {formatDuration(lifetime.duration.years, lifetime.duration.remainMonths)}
                  </p>
                  <dl className="result-list">
                    <div><dt>総受取額</dt><dd>{formatManYen(lifetime.totalReceived)}万円</dd></div>
                    <div>
                      <dt>運用しない場合の期間</dt>
                      <dd>
                        {lifetime.cashDuration
                          ? formatDuration(lifetime.cashDuration.years, lifetime.cashDuration.remainMonths)
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </>
              )}

              {withdrawMode === 'capital' && (
                <>
                  <p className="result-label">最初に必要な資金</p>
                  <p className="result-hero">
                    {formatManYen(neededCapital)}
                    <span>万円</span>
                  </p>
                  <dl className="result-list">
                    <div><dt>毎月の取り崩し額</dt><dd>{formatManYen(withdrawMonthly)}万円</dd></div>
                    <div><dt>受取期間</dt><dd>{withdrawYears}年</dd></div>
                    <div><dt>運用しない場合の必要資金</dt><dd>{formatManYen(withdrawMonthly * withdrawYears * 12)}万円</dd></div>
                  </dl>
                </>
              )}

              {withdrawMode === 'rate' && (
                neededWithdrawRate.ok ? (
                  <>
                    <p className="result-label">必要な年利回り</p>
                    <p className="result-hero">
                      {formatPercent(neededWithdrawRate.value)}
                      <span>%</span>
                    </p>
                    <dl className="result-list">
                      <div><dt>資金</dt><dd>{formatManYen(capital)}万円</dd></div>
                      <div><dt>毎月の取り崩し額</dt><dd>{formatManYen(withdrawMonthly)}万円</dd></div>
                      <div><dt>受取期間</dt><dd>{withdrawYears}年</dd></div>
                    </dl>
                    {neededWithdrawRate.note === 'zero_rate_sufficient' && (
                      <p className="note">運用しなくても、この資金で受取期間をまかなえます。</p>
                    )}
                  </>
                ) : (
                  <p className="note">{issueMessage(neededWithdrawRate.reason)}</p>
                )
              )}
            </section>
          </div>

          <section className="card chart-card">
            <h2>残高の推移</h2>
            <p className="card-lead">運用しながら取り崩した場合と、運用せず取り崩した場合の残高比較です。</p>
            <WithdrawalChart data={withdrawPoints} />
            <button type="button" className="ghost" onClick={() => setShowWithdrawTable((open) => !open)}>
              {showWithdrawTable ? '年ごとの残高・累計受取額を閉じる' : '年ごとの残高・累計受取額を開く'}
            </button>
            {showWithdrawTable && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>年</th>
                      <th>運用あり残高</th>
                      <th>運用あり累計受取</th>
                      <th>運用なし残高</th>
                      <th>運用なし累計受取</th>
                    </tr>
                  </thead>
                  <tbody>
                    {withdrawPoints.map((row) => (
                      <tr key={row.year}>
                        <td>{Number.isInteger(row.year) ? `${row.year}年` : `${row.year.toFixed(1)}年`}</td>
                        <td>{formatManYen(row.invested)}</td>
                        <td>{formatManYen(row.investedReceived)}</td>
                        <td>{formatManYen(row.cash)}</td>
                        <td>{formatManYen(row.cashReceived)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <footer className="assumptions">
        <h2>計算の前提</h2>
        <ul>
          <li>利回りは年率を12で割った月複利で計算しています。毎月の積立と取り崩しは、各月末に行う前提です。</li>
          <li>税金を考慮する場合、運用終了時点のプラスの運用益に20.315%（所得税・復興特別所得税・住民税）を課す簡易計算です。NISAなどの非課税制度では税額0として扱います。</li>
          <li>手数料、インフレ、利回りの変動、途中換金のタイミングは考慮していません。</li>
          <li>表示結果はシミュレーションであり、将来の運用成果を保証するものではありません。</li>
        </ul>
      </footer>
    </div>
  )
}
