import { useEffect, useState } from 'react'

// Otomatik oynayan örnek: önce bir doğru (turuncu), sonra bir yanlış
// (gri + üstü çizili, doğru şık turuncu) cevap.
const STEPS = [
  {
    image: '/img/demo-1.png',
    options: ['Drake Hotline Bling', 'Distracted Boyfriend', 'Two Buttons', 'Gigachad'],
    correct: 0,
    picked: 0,
  },
  {
    image: '/img/demo-2.png',
    options: ['Woman Yelling at Cat', 'Drake Hotline Bling', 'Distracted Boyfriend', 'Doge'],
    correct: 2,
    picked: 1,
  },
]

// Zaman çizelgesi (ms): soru 1 göster → cevapla → soru 2 göster → cevapla → bitir
const T_ANSWER_1 = 1600
const T_Q2 = 3400
const T_ANSWER_2 = 5000
export const DEMO_DURATION = 7000

export function DemoScene({ onFinish }: { onFinish: () => void }) {
  const [step, setStep] = useState(0)
  const [answered, setAnswered] = useState(false)

  useEffect(() => {
    const ts = [
      setTimeout(() => setAnswered(true), T_ANSWER_1),
      setTimeout(() => { setStep(1); setAnswered(false) }, T_Q2),
      setTimeout(() => setAnswered(true), T_ANSWER_2),
      setTimeout(onFinish, DEMO_DURATION),
    ]
    return () => ts.forEach(clearTimeout)
  }, [onFinish])

  const s = STEPS[step]
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="subtitle">Nasıl oynanır?</p>
      <p className="muted" style={{ margin: 0 }}>
        {step === 0 ? 'Meme’i gör, adını bul.' : 'Yanlış seçersen doğrusu turuncu yanar.'}
      </p>
      <div className="meme-slot">
        <img src={s.image} alt="Örnek meme" />
      </div>
      <div className="options">
        {s.options.map((o, i) => {
          let cls = 'opt'
          if (answered && i === s.correct) cls += ' opt-correct'
          else if (answered && i === s.picked) cls += ' opt-wrong'
          return (
            <div key={o} className={cls} data-testid={`demo-opt-${i}`}>
              {o}
            </div>
          )
        })}
      </div>
    </div>
  )
}
