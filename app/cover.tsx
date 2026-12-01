export function Cover() {
  return (
    <div className="cover" aria-hidden="true">
      <div className="cover-stage">
        <span className="bubble en">Hello!</span>
        <span className="bubble ru">Привет!</span>
        <div className="book">
          <div className="booktop">
            Lingora <i>✳</i>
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
