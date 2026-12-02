import { BinaryDrop } from '#components/binary-drop.tsx';
import { TryItOut } from '#components/try-it-out.tsx';

export function Hero() {
  return (
    <section className="launch-intro">
      <h1>
        Small apps, <em className="brand-highlight">online.</em>
      </h1>
      <p>Upload a binary to get a web address and storage that stays with your app.</p>
      <div className="launch-panel">
        <div className="launch-upload">
          <BinaryDrop />
        </div>
        <TryItOut />
      </div>
    </section>
  );
}
