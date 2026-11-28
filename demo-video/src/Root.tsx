import { AbsoluteFill, Audio, Composition, Sequence, Series, staticFile } from 'remotion'
import { Scene1 } from './Scene1'
import { AppScene } from './lib/AppScene'
import { frames } from './lib/timeline'
import { Outro, outro } from './scenes/Outro'
import { SCENES } from './scenes/scenes'

const BUILT = Object.entries(SCENES).map(([k, f]) => ({ id: k.replace('scene', 'Scene'), b: f() }))
const OUTRO = outro()
const S1 = 330
const TOTAL = S1 + BUILT.reduce((a, x) => a + frames(x.b), 0) + frames(OUTRO)

/** Audio adegan 1 (sama dengan scripts/mix-scene1.sh) supaya video penuh bisa dirender sekali jalan. */
function Scene1Audio({ voice }: { voice: boolean }) {
  const at: [number, string, number][] = [
    [0, 'whoosh', 0.8],
    [2.85, 'whoosh', 1],
    [6.05, 'whoosh', 1],
    [9.75, 'whoosh', 0.7],
    [3.93, 'pop', 1],
    [4.4, 'pop', 1],
    [4.87, 'pop', 1],
    [5.33, 'pop', 1],
    [5.8, 'pop', 1],
    [6.4, 'impact', 1],
    [7.13, 'shimmer', 1],
    [7.6, 'whoosh_long', 1],
  ]
  return (
    <AbsoluteFill>
      {voice && (
        <Sequence from={Math.round(0.35 * 30)} layout="none">
          <Audio src={staticFile('vo/s1_1.wav')} />
        </Sequence>
      )}
      {at.map(([t, f, v], i) => (
        <Sequence key={i} from={Math.round(t * 30)} durationInFrames={75} layout="none">
          <Audio src={staticFile(`sfx/${f}.wav`)} volume={v} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}

function Full({ voice }: { voice: boolean }) {
  return (
    <Series>
      <Series.Sequence durationInFrames={S1}>
        <Scene1 />
        <Scene1Audio voice={voice} />
      </Series.Sequence>
      {BUILT.map(({ id, b }) => (
        <Series.Sequence key={id} durationInFrames={frames(b)}>
          <AppScene b={b} voice={voice} />
        </Series.Sequence>
      ))}
      <Series.Sequence durationInFrames={frames(OUTRO)}>
        <Outro voice={voice} />
      </Series.Sequence>
    </Series>
  )
}

export function Root() {
  const v = { width: 1920, height: 1080, fps: 30 }
  return (
    <>
      <Composition id="Scene1" component={Scene1} {...v} durationInFrames={S1} />
      {BUILT.map(({ id, b }) => (
        <Composition key={id} id={id} component={AppScene} {...v} durationInFrames={frames(b)} defaultProps={{ b, voice: true }} />
      ))}
      <Composition id="Scene10" component={Outro} {...v} durationInFrames={frames(OUTRO)} defaultProps={{ voice: true }} />
      <Composition id="Full" component={Full} {...v} durationInFrames={TOTAL} defaultProps={{ voice: true }} />
    </>
  )
}
