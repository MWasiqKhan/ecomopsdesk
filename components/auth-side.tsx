import { APP_NAME } from "@/lib/config";

export function AuthSide() {
  return (
    <aside className="auth__side">
      <div className="mark"><i>{APP_NAME[0]}</i><span>{APP_NAME}</span></div>
      <div>
        <h2>Every store, every order, every day.</h2>
        <p>The daily work log for the EcomAuto and EcomDigitz teams: listings, orders, buyer replies and refunds for each client, kept on our own server.</p>
      </div>
      <div className="auth__list">
        <div><i>1</i>Access by invitation only</div>
        <div><i>2</i>Client passwords stored encrypted</div>
        <div><i>3</i>Every change is logged with a name</div>
      </div>
    </aside>
  );
}
