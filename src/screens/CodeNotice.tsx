import { useState } from 'react';
import { RecoveryCode } from '../components/RecoveryCode';
import { expressionSrc } from '../config';

export function CodeNotice({ code, recovered, onContinue }: { code: string; recovered: boolean; onContinue: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <main className="screen center">
      <img className="mascot" src={expressionSrc(recovered ? 'yay' : 'lalala')} alt="" style={{ width: 200 }} />
      <h2 className="title-sm">{recovered ? '다시 만나서 반가워!' : '환영해!'}</h2>
      <p className="muted">
        {recovered ? '이전 복구 코드는 이제 쓸 수 없어요. 새 코드를 저장해 줘.' : '이 기기는 다음부터 자동으로 들어와요.'}
        <br />휴대폰을 바꾸거나 브라우저 데이터가 지워지면 이 <b>복구 코드</b>가 필요해요.
        메모 앱이나 사진으로 꼭 저장해 줘. (다시는 보여 주지 않아요)
      </p>
      <RecoveryCode code={code} />
      <label className="check-line">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> 저장했어요
      </label>
      <button className="btn primary big" disabled={!saved} onClick={onContinue}>들어가기</button>
    </main>
  );
}
