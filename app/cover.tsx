/** Drawn, not typed: the ✳ character turns into a colour emoji on iPhone. */
function Asterisk() {
  return (
    <svg className="book-star" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Cover() {
  return (
    <div className="cover" aria-hidden="true">
      <div className="cover-stage">
        <span className="bubble en">Hello!</span>
        <span className="bubble ru">Привет!</span>
        <div className="book">
          <div className="booktop">
            Lingora <Asterisk />
          </div>
          <div className="sun" />
          <div className="hill one" />
          <div className="hill two" />
          <div className="booktitle">
            Hello<span>Привет</span>
          </div>
          <small>EN &nbsp; / &nbsp; RU</small>
        </div>
      </div>
    </div>
  );
}
