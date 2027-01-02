// Shop inquiry auto-reply (livingshow.kr/shop/ and /shop/roman-shade/). Operating notes: 문의_자동응답/운영기준.md
// - Runs in the visitor's browser only. Nothing typed here is sent or stored; a person gets it when the visitor pastes it into Kakao.
// - It answers from TOPICS and nothing else. Anything it does not recognise goes to a person instead of being guessed.
// - The prices come from site_src/shop_products.json (build_shop.ps1 puts them into data-price and data-per-m on the script tag), so they are written in one place.
(function () {
  'use strict';

  /* ---- 1. 대표님이 확정하면 채우는 값. 비어 있으면 그 질문은 상담으로 넘깁니다. 문장 그대로 손님에게 보입니다. ---- */
  var FACTS = {
    shipping: '',   // 배송비와 발송 기간   예) '배송비는 0,000원이고, 주문하신 뒤 0일 안에 보내 드려요.'
    payment: '',    // 결제 방법
    parts: '',      // 레일·브래킷·줄 포함 여부와 다는 방법
    cord: '',       // 올리고 내리는 방식 (줄인지, 어린이 안전 장치가 있는지)
    wash: '',       // 세탁 방법
    material: '',   // 혼용률과 제조국
    returns: '',    // 교환·반품 기준 (기간, 배송비)
    repair: ''      // 고장·수리(A/S) 기준
  };

  var PHONE = '010-8289-2979', KAKAO = 'http://pf.kakao.com/_xnjxnWX/chat', OPEN = 10, CLOSE = 17, HOURS = '평일 10:00–17:00';
  var HOURS_ALL = '· 담당자 상담: ' + HOURS + '\n· 쇼룸 방문: 매일 10:00–17:00, 예약제\n· 자동 답변: 24시간';
  var LATER = '지금은 담당자 상담 시간(' + HOURS + ')이 아니에요. 남겨 주시면 다음 상담일에 확인하고 답해 드려요.';
  var TEL = /01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/;
  var PRODUCT = '나뭇잎 번아웃 · 무지 화이트 로만쉐이드', PRODUCT_URL = '/shop/roman-shade/';
  var SHEET = 150, HEIGHT = 235, OVERLAP = 10, MAXQ = 3;   // same numbers as the order form in shop_roman-shade.html

  /* ---- 2. 질문과 답. keys = 손님 말에 들어 있으면 이 질문으로 보는 낱말(띄어쓰기 없이) ----
     urgent: 산 뒤의 문의라 이것만 답하고 바로 사람에게 · solo: 다른 답과 함께 내지 않음
     not: 이 모양이면 그 질문이 아님 · talk: 답 아래에 상담 버튼 · form: 카카오톡에 붙여 넣을 빈칸 · ask: 다음 말의 숫자를 창 너비로 봄
     call: 전화 버튼만 · leave: '양식으로 남기기' 버튼 · sheet: 남기기 양식을 바로 엶 (값은 답 받을 방법) */
  var TOPICS = {
    status: { chip: '주문·배송 확인', urgent: true, talk: true, not: /주문하면|시키면|지금주문|주문시|사면|답장|답변|답이|연락이/,   // asked before buying → ship
      keys: ['주소변경', '주소바꿔', '주소를바꿔', '주소잘못', '주소를잘못', '주문했는데', '주문한거', '주문한게', '주문한상품', '주문확인', '주문내역', '배송조회', '배송확인', '배송상태', '송장', '운송장', '언제와', '언제오', '안와요', '안왔', '아직안', '안오네', '도착안', '출발했', '발송됐', '발송했'],
      a: '주문하신 내용은 담당자가 찾아보고 알려 드려요. 아래 버튼을 누르면 필요한 빈칸이 복사돼요. 채워서 보내 주세요.',
      form: ['주문하신 분 성함: ', '주문한 날: '], next: ['ship', 'returns'] },
    defect: { chip: '상품에 문제가 있어요', urgent: true, talk: true, not: /고장나면|고장이나면|고장시|불량이면|불량일/,   // asked before buying → repair, returns
      keys: ['불량', '파손', '하자', '찢어', '찢겨', '찢긴', '뜯어', '뜯긴', '구멍났', '구멍이났', '구멍이있', '고장', '끊어졌', '끊어져', '부러졌', '부러진', '부러져', '깨져', '깨졌', '안올라', '안내려', '잘못왔', '잘못온', '잘못배송', '오배송', '다른게왔', '다른상품이', '빠져있', '누락', '안들어있', '덜왔', '얼룩이있', '얼룩있', '오염이있', '오염돼'],
      a: '불편을 드려 죄송해요. 문제가 있는 곳과 전체 모습을 사진으로 찍어 보내 주시면, 담당자가 확인하고 처리 방법을 알려 드려요.',
      form: ['주문하신 분 성함: ', '받은 날: ', '문제가 있는 곳: ', '(사진을 함께 보내 주세요)'], next: ['returns', 'hours'] },
    returns: { chip: '교환·반품', urgent: true, talk: true,
      keys: ['교환', '반품', '환불', '취소', '반송', '무르', '마음에안들', '맘에안들'],
      a: function () { return (FACTS.returns || '교환·반품·취소는 주문 내용을 확인하고 안내해 드려요.') + ' 아래 빈칸을 채워 보내 주시면 담당자가 확인해요.'; },
      form: ['주문하신 분 성함: ', '받은 날(받기 전이면 비워 두세요): ', '교환·반품·취소 이유: '], next: ['defect', 'hours'] },

    late: { urgent: true, talk: true, leave: true,
      keys: ['답이없', '답장이없', '답변이없', '답장없', '답변없', '답이안', '답장이안', '답변이안', '답장안', '답변안', '답안와', '답안오', '답이아직', '답장이아직', '답변이아직', '답이늦', '답장이늦', '답변이늦', '안읽', '읽씹', '연락이안', '연락이없', '연락없', '전화안받', '전화를안받', '전화도안받'],
      a: function (c) { return '답이 늦어 죄송해요. ' + (open_(c) ? '지금은 담당자 상담 시간이니 급하시면 전화로 확인해 주세요. 카카오톡에는 먼저 보내신 날을 함께 적어 주시면 찾기 쉬워요.' : '지금은 담당자 상담 시간(' + HOURS + ')이 아니에요. 보내신 내용은 다음 상담일에 확인하고 답해 드려요.'); },
      form: ['성함: ', '먼저 보내신 날: '], next: ['callback', 'hours'] },
    complaint: { urgent: true, talk: true, leave: true, not: /영업신고/,
      keys: ['불만', '컴플레인', '항의', '신고', '소비자원', '소비자보호', '화나', '화가나', '짜증', '열받', '책임자'],
      a: function (c) { return '불편을 드려 죄송해요. 담당자가 직접 확인하고 답해 드릴게요.' + (open_(c) ? ' 어떤 일이 있었는지 남겨 주세요.' : ' ' + LATER); },
      form: ['주문하신 분 성함: ', '불편하셨던 점: '], next: ['callback', 'hours'] },

    price: { chip: '가격', ask: true, talk: true, next: ['size', 'ship', 'order'], not: /얼마나(?!해|하|드|될|되|나와)|(배송비|택배비)(는|가)?얼마/,
      keys: ['가격', '얼마', '비용', '금액', '견적', '단가', '판매가', '할인', '세일', '비싸', '저렴'],
      a: function (c) {
        return (c.price ? '한 장(150 × 235cm)에 ' + c.price + '이에요.' + (c.perM ? ' 커튼은 창 너비 1m에 ' + c.perM + '이고, 커튼 레일·봉은 별도예요.' : '') + ' 다른 상품은 상품 페이지에 적힌 가격을 봐 주시고, ‘가격 상담’으로 된 상품은 상담에서 알려 드려요.' : '가격은 원단과 장수를 확인하고 상담에서 알려 드려요.') + (c.width ? '' : (c.perM ? ' 로만쉐이드는' : '') + ' 창 너비를 cm로 적어 주시면 몇 장이 필요한지 바로 계산해 드릴게요.');
      } },
    size: { chip: '몇 장이 필요해요?', ask: true, next: ['measure', 'height', 'price'],
      keys: ['몇장', '장수', '몇개', '너비', '넓이', '가로', '사이즈', '크기', '치수', '규격', '큰창', '넓은창', '통창'],
      a: '창 너비를 cm로 적어 주세요. 몇 장이 필요한지 바로 계산해 드려요. (예: 260)\n한 장은 가로 150cm, 세로 235cm 완성품이에요.' },
    measure: { chip: '창 재는 방법', ask: true, next: ['size', 'height', 'install'],
      keys: ['재는법', '재는방법', '재나요', '재면', '재야', '어떻게재', '어디를재', '어디서부터재', '측정', '줄자'],
      a: '창에 달 때는 창틀 바깥쪽 끝에서 끝까지 재 주세요. 커튼박스 안에 달 때는 박스 안쪽 너비를 재면 돼요. 잰 너비를 적어 주시면 장수를 계산해 드려요.' },
    height: { chip: '세로 길이', talk: true, next: ['size', 'custom', 'measure'],
      keys: ['세로', '높이', '길이', '기장', '짧게', '줄여', '줄일', '수선', '바닥까지'],
      a: '완성품 한 장의 세로는 235cm예요. 다는 자리에서 바닥까지 높이가 많이 다르면 주문 전에 상담으로 확인해 주세요.' },
    custom: { chip: '맞춤 제작', talk: true, next: ['size', 'jeju', 'price'],
      keys: ['맞춤', '주문제작', '제작되', '제작가능', '제작해', '430', '4장'],
      a: '지금 파는 로만쉐이드는 150 × 235cm 완성품이에요. 430cm보다 넓은 창은 사이즈 상담 후 안내해 드리거나 맞춤 제작해요.' },
    order: { chip: '주문 방법', next: ['size', 'pay', 'ship'], link: ['주문하러 가기', PRODUCT_URL + '#order'],
      keys: ['주문방법', '주문은어떻게', '주문어떻게', '어떻게주문', '어떻게사', '어디서사', '구매방법', '구매하', '구입', '사고싶', '주문하고싶', '주문할게', '주문하려', '주문하기', '스마트스토어'],
      a: '원단과 장수를 고르고 ‘카카오톡으로 주문하기’를 누르면 주문 내용이 복사돼요. 채팅창에 붙여 넣어 보내 주시면 가격과 배송 일정을 안내해 드려요. 전화로도 주문받아요.' },
    one: { next: ['size', 'price', 'ship'],
      keys: ['한장만', '1장만', '한장도', '한장부터', '낱장', '최소주문', '최소수량'],
      a: '한 장부터 주문하실 수 있어요. 한 장은 창 너비 150cm까지예요.' },
    pay: { chip: '결제', talk: function () { return !FACTS.payment; }, next: ['order', 'ship', 'price'],
      keys: ['결제', '카드', '무통장', '입금', '계좌', '할부', '네이버페이', '카카오페이', '영수증', '세금계산서'],
      a: function () { return FACTS.payment || '홈페이지에서는 결제하지 않아요. 주문 내용을 확인한 뒤 결제 방법을 상담에서 안내해 드려요.'; } },
    ship: { chip: '배송', talk: function () { return !FACTS.shipping; }, next: ['order', 'returns', 'status'],
      keys: ['배송', '택배', '배달', '발송', '며칠', '얼마나걸', '주문하면언제', '시키면언제', '사면언제', '언제받', '지금주문', '도착', '도서산간'],
      a: function () { return '완성품이라 전국으로 보내 드려요. ' + (FACTS.shipping || '배송비와 받으시는 날은 주문을 확인할 때 알려 드려요.'); } },

    fabric: { chip: '두 원단의 차이', next: ['sheer', 'layer', 'photo'],
      keys: ['원단', '무늬', '나뭇잎', '번아웃', '무지', '화이트', '샤넬지', '차이', '어떤게좋', '추천', '색상', '컬러', '무슨색', '색깔', '다른색', '색도', '블랙', '검정', '그레이', '회색', '베이지', '아이보리', '두께', '두꺼', '어울', '걸어도'],
      a: '원단은 두 가지예요.\n· 나뭇잎 번아웃: 잎 모양대로 원단을 녹여 낸 무늬라 잎 자리가 비쳐요. 거실처럼 눈에 띄는 창에 걸어요.\n· 무지 화이트: 결이 도톰한 샤넬지 흰 원단이에요. 침실이나 작은 창, 번아웃 양옆에 걸어요.' },
    sheer: { chip: '비침·암막', next: ['fabric', 'layer', 'photo'],
      keys: ['비침', '비치', '비쳐', '비칠', '암막', '빛차단', '차광', '햇빛', '햇살', '눈부', '어두', '어둡', '사생활', '밖에서', '밖에보', '안보이', '투명', '시스루'],
      a: '두 원단 모두 얇게 비치는 원단이고 암막이 아니에요. 밤에 실내 불을 켜면 밖에서 안이 비칠 수 있어요.' },
    warm: { next: ['sheer', 'fabric'],
      keys: ['방한', '단열', '보온', '외풍', '웃풍', '따뜻', '추위', '추워', '방음', '자외선'],
      a: '방한·단열 같은 성능은 확인된 자료가 없어서 된다고 말씀드릴 수 없어요. 두 원단 모두 얇게 비치는 원단이에요.' },
    fire: { talk: true, next: ['jeju', 'hours'], link: ['숙소 커튼 보기', '/stay/#fabric'],
      keys: ['방염', '소방서', '소방법', '불에안타'],
      a: '온라인으로 파는 이 로만쉐이드는 방염이 확인된 상품이 아니에요. 펜션·호텔 객실 커튼은 방염성능검사 합격표시가 붙은 원단으로 맞춤 제작해 드릴 수 있어요. 우리 숙소에 맞는 기준은 관할 소방서에 확인해 주세요.' },
    layer: { chip: '섞어 걸기', next: ['size', 'fabric', 'install'],
      keys: ['섞어', '섞을', '겹쳐', '겹치', '겹침', '레이어', '같이걸', '두가지', '세장'],
      a: '넓은 거실 창에는 세 장을 겹쳐 걸어요. 양옆 무지는 커튼박스 안쪽에, 가운데 번아웃은 무지 바로 앞에 붙여 달아요. 겹치는 폭은 창에 맞춰 잡으면 돼요.' },
    photo: { chip: '실제 색과 사진', next: ['fabric', 'see'],
      keys: ['실제색', '실제사진', '실제원단', '사진이랑', '사진과', '화면이랑', '화면과', '색이달', '색차이', 'ai', '합성', '연출'],
      a: '화면과 실제 원단의 색은 다를 수 있어요. 상품 페이지에서 ‘실제 원단 사진’이라고 적힌 사진을 기준으로 봐 주세요. ‘공간에 꾸며 본 이미지’는 실제 원단 사진을 바탕으로 연출한 것이에요.' },
    see: { chip: '직접 볼 수 있나요?', talk: true, next: ['photo', 'hours'], link: ['리빙쇼 방문 안내', '/visit/'],
      keys: ['매장', '쇼룸', '전시', '직접볼', '직접보', '실물', '만져', '방문', '위치', '주소', '어디에있', '샘플', '견본', '스와치'],
      a: '이 로만쉐이드는 온라인으로 파는 상품이라 지금은 매장에서 보실 수 없어요. 원단이 더 궁금하시면 상담으로 물어봐 주세요. 다른 커튼·블라인드는 쇼룸에서 상담해 드려요. 쇼룸은 매일 10:00–17:00, 예약제예요.' },

    install: { chip: '설치·부속', talk: true, next: ['motor', 'jeju', 'measure'],
      keys: ['설치', '부속', '레일', '브라켓', '브래킷', '구성품', '뭐가포함', '무엇이포함', '포함돼', '포함되', '나사', '피스', '드릴', '못질', '못박', '타공', '구멍뚫', '구멍을뚫', '벽을뚫', '벽뚫', '커튼박스', '커튼봉', '벽에달', '천장', '달기', '다는법', '다는방법', '어떻게달', '혼자달', '조립'],
      a: function () { return (FACTS.parts || '부속과 다는 방법은 다는 자리(커튼박스인지 벽인지)를 보고 안내해 드려요. 창 사진을 함께 보내 주세요.') + ' 커튼은 레일·봉이 별도이고, 패널 커튼은 패널 레일이 들어 있어요. 제주에 계시면 실측부터 시공까지 리빙쇼가 해 드려요.'; } },
    cord: { chip: '올리고 내리기', talk: function () { return !FACTS.cord; }, next: ['motor', 'install'],
      keys: ['줄로', '줄이있', '줄이없', '줄을', '줄당', '당기', '당겨', '코드', '손으로', '작동', '올리고내', '어떻게올', '어떻게내', '아이가', '아기가', '고양이', '강아지'],
      a: function () { return FACTS.cord || '올리고 내리는 방식은 상담에서 안내해 드려요. 어린아이나 반려동물이 있으면 함께 알려 주세요.'; } },
    motor: { chip: '전동', talk: true, next: ['install', 'price'],
      keys: ['전동', '모터', '리모컨', '리모콘', '자동으로', '배터리', '충전', '콘센트', '전기선', '스마트홈', '음성'],
      a: '요즘 전동은 충전식 배터리로 움직여요. 창 옆에 콘센트가 없어도 되고 벽을 따라 내려오는 선도 없어요. 전동으로 하실 분은 주문 전에 상담으로 알려 주세요.' },
    repair: { talk: true, next: ['returns', 'motor'],
      keys: ['에이에스', 'as되', 'as가', 'as는', 'as기간', '애프터', '고장나면', '고장이나면', '고장시', '수리', '보증', '무상'],
      a: function () { return FACTS.repair || '고장이나 수리(A/S) 기준은 상담에서 안내해 드려요.'; } },
    wash: { chip: '세탁', talk: function () { return !FACTS.wash; }, next: ['material', 'fabric'],
      keys: ['세탁', '빨래', '빨아', '빨수', '물세탁', '드라이', '청소', '먼지', '다림', '관리법', '관리방법'],
      a: function () { return FACTS.wash || '세탁 방법은 원단마다 확인해서 상담에서 알려 드려요.'; } },
    material: { chip: '소재·제조국', talk: function () { return !FACTS.material; }, next: ['fabric', 'wash'],
      keys: ['소재', '혼용', '재질', '폴리', '린넨', '면인가', '제조국', '원산지', '국산', '중국산', '어디서만'],
      a: function () { return FACTS.material || '원단 혼용률과 제조국은 상담에서 확인해 드려요.'; } },

    jeju: { chip: '제주 실측·시공', talk: true, next: ['custom', 'hours'], link: ['커튼·블라인드 시공 보기', '/fabric/'],
      keys: ['제주', '실측', '시공', '출장', '재러', '달아주', '달아줘', '설치해주', '설치해줘', '기사님'],
      a: '제주에 계시면 리빙쇼가 창을 직접 재고, 잰 치수에 맞춰 맞춤 제작해 달아 드려요. 창 사진을 먼저 보내 주시면 상담이 빨라요. 제주 밖으로는 완성품을 보내 드려요.',
      form: ['지역: ', '창 개수: ', '(창 사진을 함께 보내 주세요)'] },
    stay: { talk: true, next: ['jeju', 'hours'], link: ['숙소 세팅 보기', '/stay/'],
      keys: ['펜션', '호텔', '리조트', '숙소', '객실', '민박', '에어비앤비', '납품', '대량', '도매', '업체', '사업자'],
      a: '펜션·호텔 객실과 대량 주문은 상담으로 안내해 드려요. 새로 여는 숙소인지 운영 중인 숙소인지, 객실 수와 원하시는 시기를 알려 주시면 빨라요.',
      form: ['숙소(새로 여는 곳 / 운영 중인 곳): ', '객실 수: ', '원하시는 시기: '] },
    other: { chip: '다른 상품', talk: true, next: ['jeju', 'hours'],
      keys: ['다른상품', '다른제품', '다른원단', '다른커튼', '인스타', '릴스', '게시물', '망사', '버들', '테이프', '쉬폰', '블라인드', '구름쉐이드', '볼륨쉐이드', '속커튼', '겉커튼', '쿠션', '러너', '가구', '소파', '벽난로', '침구'],
      a: 'Shop 목록에서 로만쉐이드·커튼·패널 커튼을 바로 주문하실 수 있어요. 다른 원단도 하나씩 올리고 있어요. 목록에 없는 상품이나 인스타그램에서 보신 상품이라면 게시물 링크나 화면을 상담으로 보내 주세요.' },
    hours: { chip: '영업시간', talk: true, leave: true, next: ['callback', 'see'], link: ['방문 안내', '/visit/'],
      keys: ['상담시간', '영업시간', '운영시간', '영업하', '몇시', '휴무', '쉬는날', '주말', '일요일', '토요일', '전화번호', '연락처', '문여', '문닫', '오늘하'],
      a: function (c) { return (open_(c) ? '지금은 담당자 상담 시간이에요.' : LATER) + '\n' + HOURS_ALL + '\n· 전화: ' + PHONE; } },
    holiday: { talk: true, leave: true, next: ['hours'],
      keys: ['공휴일', '명절', '연휴', '설날', '추석', '크리스마스', '성탄절', '신정', '빨간날'],
      a: '공휴일과 명절 일정은 담당자가 확인해서 알려 드려요.\n' + HOURS_ALL },
    callback: { chip: '전화로 받고 싶어요', sheet: '전화', next: ['hours', 'price'],
      keys: ['전화주세', '전화주시', '전화주실', '전화줘', '전화해주', '전화해줘', '전화좀', '전화부탁', '전화받고', '전화로받', '전화로상담', '전화상담', '전화로설명', '연락주세', '연락주시', '연락주실', '연락줘', '연락해주', '연락해줘', '연락부탁', '연락받', '콜백', '통화하고', '통화가능', '통화원', '다시전화'],
      a: function (c) { return (c.phone ? '적어 주신 번호는 아직 전달되지 않았어요. ' : '') + '아래 양식을 카카오톡으로 보내 주시면 담당자가 전화드려요. 전화는 상담 시간(' + HOURS + ')에 드려요.'; } },
    leave: { chip: '문의 남기기', sheet: '카카오톡', next: ['callback', 'hours'],
      keys: ['남길', '남기', '남겨', '남겼', '접수', '양식', '상담신청', '상담예약', '문의하기'],
      a: function (c) { return (open_(c) ? '' : LATER + '\n') + '아래 칸을 채우고 버튼을 누르면 내용이 정리돼 복사돼요. 카카오톡 채팅창에 붙여 넣어 보내 주셔야 접수돼요.'; } },
    nokakao: { call: true, next: ['hours'],
      keys: ['카톡없', '카톡이없', '카톡안', '카톡을안', '카톡못', '카톡을못', '카톡말고', '카카오톡없', '카카오톡이없', '카카오톡안', '카카오톡을안', '카카오톡못', '카카오톡말고', '카카오말고', '문자로', '문자되', '문자보내'],
      a: function (c) { return '카카오톡을 안 쓰시면 전화로 상담하실 수 있어요. ' + PHONE + '로 주세요. 담당자 상담 시간은 ' + HOURS + '이에요.'; } },
    paste: { talk: true, leave: true, next: ['callback', 'hours'],
      keys: ['복사가안', '복사안', '복사가되지', '붙여넣', '카톡안열', '카톡이안열', '카카오톡안열', '카카오톡이안열', '채팅창이안', '채팅방이안', '안열려', '안눌러', '안눌려'],
      a: '‘카카오톡으로 문의’를 누르면 내용이 복사돼요. 열린 채팅창의 입력칸을 길게 눌러 붙여 넣고 보내 주세요. 복사가 안 되면 여기 나온 글을 길게 눌러 복사하시거나 전화로 알려 주세요.' },
    send: { talk: true, leave: true, next: ['measure'],
      keys: ['사진보내', '사진을보내', '사진어디', '사진은어디', '사진첨부', '사진올', '사진을올', '첨부'],
      a: '여기에는 사진을 올릴 수 없어요. 카카오톡 채팅창으로 보내 주세요. 창 전체가 보이게 찍어 주시면 답이 빨라요.' },
    human: { chip: '담당자 상담', solo: true, talk: true, leave: true, next: ['callback', 'status', 'hours'],
      keys: ['상담', '사람', '직원', '담당자', '사장님', '대표님', '전화', '통화', '카톡', '카카오톡', '문의', '로봇', '챗봇', '자동답변', '자동응답'],
      a: function (c) { return '여기는 자동 답변이에요. ' + (open_(c) ? '지금은 담당자 상담 시간이니 카카오톡이나 전화로 상담하실 수 있어요. 카카오톡을 누르면 여기서 물어보신 내용이 복사돼요. 채팅창에 붙여 넣어 보내 주세요.' : LATER); } },
    thanks: { solo: true, next: ['price', 'size', 'ship'],
      keys: ['감사', '고마', '고맙', '알겠', '땡큐', 'ㄳ', 'ㄱㅅ'],
      a: '네, 더 궁금한 점이 있으면 편하게 적어 주세요.' },
    hello: { solo: true, next: ['price', 'size', 'ship', 'fabric'],
      keys: ['안녕', '하이', 'hello', '저기요', '계세요', '여보세요'],
      a: '안녕하세요, 리빙쇼예요. 무엇이 궁금하세요?' }
  };
  var FIRST = ['price', 'size', 'ship', 'fabric', 'sheer', 'install', 'motor', 'status', 'returns', 'defect', 'hours', 'leave', 'human'];
  var HELLO = '안녕하세요, 리빙쇼 Shop이에요. 궁금한 걸 고르거나 적어 주세요. 자동 답변이라 밤에도 바로 알려 드려요.\n';
  var UNKNOWN = '이 질문은 제가 정확히 답하기 어려워요. ';
  function hello(c) { return HELLO + (open_(c) ? '지금은 담당자 상담 시간이에요. (' + HOURS + ')' : LATER); }
  /** c.now is only set by the test; visitors get the real time. */
  function open_(c) { return isOpen((c && c.now) || Date.now()); }

  /* ---- 3. 손님 말 알아듣기 (화면과 상관없는 부분, 문의_자동응답/test.js가 검사) ---- */
  function sheets(cm) { return Math.max(1, Math.ceil((cm - OVERLAP) / (SHEET - OVERLAP))); }
  function squash(s) { return s.toLowerCase().replace(/[\s.,!?~^·…'"“”‘’()\[\]\/:;-]/g, ''); }

  var UNIT = '(cm|센치|센티|mm|미리|m|미터)', NUM = '(\\d+(?:\\.\\d+)?)';
  function toCm(n, unit) {
    n = parseFloat(n);
    if (/^(mm|미리)$/.test(unit)) n = n / 10;
    else if (/^(m|미터)$/.test(unit)) n = n * 100;
    else if (!unit) n = n < 10 ? n * 100 : n >= 1000 ? n / 10 : n;   // "2.6" is metres, "2600" is millimetres
    n = Math.round(n);
    return n >= 30 && n <= 3000 ? n : 0;
  }
  /** Window size in a sentence → {w, h} in cm (0 = not given). `waiting`: we have just asked for the width. */
  function readSize(text, waiting) {
    var t = text.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/(가로|세로)\s*길이/g, '$1'), m, w = 0, h = 0;
    t = t.replace(/(\d+)\s*(?:m(?!m)|미터)\s*(\d{1,2})(?!\d|\s*(?:장|개))\s*(?:cm|센치|센티)?/g, function (_, a, b) { return (a * 100 + +(b.length === 1 ? b + '0' : b)) + 'cm'; });   // 2m 60
    if ((m = t.match(new RegExp(NUM + '\\s*' + UNIT + '?\\s*[x×*]\\s*' + NUM + '\\s*' + UNIT + '?')))) {
      w = toCm(m[1], m[2] || m[4]); h = toCm(m[3], m[4] || m[2]);
      return w === SHEET && h === HEIGHT ? { w: 0, h: 0 } : { w: w, h: h };     // the product's own size, not a window
    }
    if ((m = t.match(new RegExp('(?:세로|높이|길이|기장)[^\\d]{0,6}' + NUM + '\\s*' + UNIT + '?')))) { h = toCm(m[1], m[2]); t = t.replace(m[0], ' '); }
    if ((m = t.match(new RegExp('(?:가로|너비|넓이|폭)[^\\d]{0,8}' + NUM + '\\s*' + UNIT + '?')))) w = toCm(m[1], m[2]);
    else if ((m = t.match(new RegExp(NUM + '\\s*' + UNIT + '(?![a-z])')))) w = toCm(m[1], m[2]);
    else if (waiting || /창|사이즈|크기|몇\s*장/.test(t)) {
      m = t.match(/(?:^|[^\d.])(\d{2,4}|\d\.\d{1,2})(?![\d.]|\s*(?:장|개|원|만|천|평|층|동|호|일|월|년|시|분|번|%))/);
      if (m) w = toCm(m[1], '');
    }
    return { w: w, h: h };
  }

  function sizeAnswer(s, many) {
    var n = sheets(s.w), big = n > MAXQ;
    var text = big
      ? '창 너비 ' + s.w + 'cm는 430cm보다 넓어요. 4장 이상은 사이즈 상담 후 안내해 드리거나 맞춤 제작해요.'
      : '창 너비 ' + s.w + 'cm에는 ' + n + '장이면 돼요.' + (n > 1 ? ' 옆 장과 10cm씩 겹쳐 거는 기준이에요.' : '');
    if (s.h && s.h !== HEIGHT) text += '\n완성품 세로는 235cm예요. 말씀하신 높이 ' + s.h + 'cm에 맞는지는 주문 전에 상담으로 확인해 주세요.';
    if (many) text += '\n다른 창도 너비를 하나씩 적어 주시면 계산해 드려요.';
    return { id: 'calc', text: text, ask: true, talk: big || (s.h > 0 && s.h !== HEIGHT), fill: big ? 0 : s.w, next: big ? ['custom', 'hours'] : ['price', 'ship', 'layer'] };
  }

  function val(v, c) { return typeof v === 'function' ? v(c) : v; }
  function topicAnswer(id, c) {
    var t = TOPICS[id];
    return { id: id, text: val(t.a, c), talk: !!val(t.talk, c), form: t.form, after: !!t.urgent, link: t.link, ask: !!t.ask, call: !!t.call, leave: !!t.leave, sheet: t.sheet || '', next: t.next || [] };
  }

  /** c: {price, waiting, width}; a width read here is remembered in c. Returns 1–2 answers; an unrecognised message returns the hand-over answer. */
  function answer(text, c) {
    var tel = text.match(TEL), mine = false;
    if (tel) { mine = tel[0].replace(/\D/g, '') !== PHONE.replace(/\D/g, ''); if (mine) c.phone = tel[0]; text = text.replace(TEL, ' '); }   // a phone number is not a window size
    var s = squash(text), hits = [];
    Object.keys(TOPICS).forEach(function (id) {
      var score = 0;
      if (TOPICS[id].not && TOPICS[id].not.test(s)) return;
      TOPICS[id].keys.forEach(function (k) { if (s.indexOf(k) >= 0) score += k.length; });
      if (score) hits.push({ id: id, score: score, t: TOPICS[id] });
    });
    hits.sort(function (a, b) { return (b.t.urgent ? 1 : 0) - (a.t.urgent ? 1 : 0) || (a.t.solo ? 1 : 0) - (b.t.solo ? 1 : 0) || b.score - a.score; });
    if (hits.length && hits[0].t.urgent) return [topicAnswer(hits[0].id, c)];
    var out = [], size = readSize(text, c.waiting);
    if (size.w) { c.width = size.w; out.push(sizeAnswer(size, /각각|(두|세|네|[2-9])(개|군데|곳)/.test(s))); hits = hits.filter(function (h) { return ['size', 'measure', 'height', 'custom'].indexOf(h.id) < 0; }); }
    hits = hits.filter(function (h, i) { return !h.t.solo || (i === 0 && !out.length); });
    hits.slice(0, 2 - out.length).forEach(function (h) { if (h.score * 2 >= hits[0].score) out.push(topicAnswer(h.id, c)); });
    if (mine && !out.some(function (r) { return r.id === 'callback'; })) out = out.slice(0, 1).filter(function (r) { return r.id !== 'human'; }).concat(topicAnswer('callback', c));
    return out.length ? out : [{ id: 'unknown', text: UNKNOWN + (open_(c) ? '담당자에게 이어 드릴게요.' : LATER), talk: true, leave: true, next: ['price', 'size', 'ship'] }];
  }

  /** What the visitor pastes into Kakao: the product, the calculated window, the questions, and blanks to fill in. */
  function memo(c) {
    var lines = ['[리빙쇼 Shop 문의]'];
    if (c.product) lines.push('상품: ' + c.product);
    if (c.after) { /* about an order already placed: the window in the calculator does not matter */ }
    else if (c.order) lines.push('고른 내용: ' + c.order);
    else if (c.width) lines.push('창 너비: ' + c.width + 'cm' + (sheets(c.width) > MAXQ ? ' (4장 이상)' : ' (' + sheets(c.width) + '장)'));
    if (c.asked.length) lines.push('문의: ' + c.asked.slice(c.after ? -1 : -3).join(' / ').slice(0, 300));
    return lines.concat(c.form || []).join('\n');
  }
  /** The filled-in form: v = {kind, name, phone, how, when, text}. Empty boxes are left out. */
  var KINDS = ['온라인 주문', '제주 실측·시공', '펜션·호텔 객실', '주문한 상품', '기타'];
  function sheetMemo(c, v) {
    var head = memo({ product: v.kind === KINDS[0] || v.kind === KINDS[3] ? c.product : '', order: v.kind === KINDS[0] ? c.order : '', width: v.kind === KINDS[0] ? c.width : 0, asked: [] });
    return [head, '문의 종류: ' + v.kind, v.name && '성함: ' + v.name, v.phone && '연락처: ' + v.phone, '답 받을 방법: ' + v.how + (v.when ? ' (' + v.when + ')' : ''), '내용: ' + v.text].filter(Boolean).join('\n');
  }
  /** Calls are answered in shop hours, weekends included (채널통일_정보시트.md 영업시간), so the phone button is hidden at night. */
  function canCall(now) { var h = new Date(now + 9 * 3600e3).getUTCHours(); return h >= OPEN && h < CLOSE; }
  function isOpen(now) { var d = new Date(now + 9 * 3600e3), h = d.getUTCHours(); return d.getUTCDay() % 6 !== 0 && h >= OPEN && h < CLOSE; }   // Korean time, Mon–Fri

  if (typeof module !== 'undefined' && module.exports) { module.exports = { TOPICS: TOPICS, FACTS: FACTS, FIRST: FIRST, answer: answer, readSize: readSize, sheets: sheets, memo: memo, sheetMemo: sheetMemo, hello: hello, isOpen: isOpen, canCall: canCall }; return; }

  /* ---- 4. 화면 ---- */
  var script = document.currentScript;
  var ctx = { price: (script && script.getAttribute('data-price')) || '', perM: (script && script.getAttribute('data-per-m')) || '', waiting: false, width: 0, asked: [], real: [], form: null, after: false, phone: '', product: '', order: '' };
  var widthBox = document.getElementById('w'), touched = false;

  function setWidth(cm) { widthBox.value = cm; widthBox.dispatchEvent(new Event('input', { bubbles: true })); }
  if (widthBox) {
    ctx.product = PRODUCT;
    document.getElementById('order').addEventListener('input', function () { touched = true; });
    ['minus', 'plus'].forEach(function (id) { document.getElementById(id).addEventListener('click', function () { touched = true; }); });
    var q = parseInt(new URLSearchParams(location.search).get('w'), 10);           // arriving from the list page's calculator
    if (q >= 30 && q <= 3000) { history.replaceState(null, '', location.pathname + location.hash); setWidth(q); }
  }

  var css = '.cs-btn{position:fixed;z-index:19;right:max(14px,calc(50% - 256px));bottom:calc(16px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:7px;height:48px;padding:0 17px 0 14px;border:0;border-radius:999px;background:var(--ink);color:#fff;font:500 0.95rem/1 var(--font-kr);cursor:pointer;box-shadow:0 4px 18px rgba(40,34,28,.28)}'
    + '.cs-btn svg{width:21px;height:21px}.buybar:not([hidden])~.cs-btn{bottom:calc(82px + env(safe-area-inset-bottom))}.cs-btn[hidden]{display:none}.cs-btn.away{visibility:hidden}'
    + '.cs{position:fixed;z-index:40;right:max(0px,calc(50% - 270px));bottom:0;width:min(540px,100%);height:min(620px,86vh);height:min(620px,86dvh);display:flex;flex-direction:column;background:var(--bg);border-radius:18px 18px 0 0;box-shadow:0 -6px 40px rgba(40,34,28,.28);overflow:hidden;font-size:0.95rem;line-height:1.65}'
    + '.cs[hidden]{display:none}.cs:focus{outline:0}'
    + '@media(min-width:700px){.cs{right:max(14px,calc(50% - 256px));bottom:16px;width:400px;border-radius:18px}}'
    + '.cs-top{display:flex;align-items:center;gap:8px;padding:12px 8px 12px 18px;background:var(--paper);box-shadow:0 1px 0 var(--line)}'
    + '.cs-top div{flex:1;min-width:0}.cs-top b{display:block;font-weight:500}.cs-top small{display:block;color:var(--soft);font-size:0.8rem;line-height:1.4}'
    + '.cs-x{width:44px;height:44px;border:0;background:none;font-size:1.5rem;line-height:1;color:var(--ink);cursor:pointer}'
    + '.cs-log{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:16px 14px 8px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}'
    + '.cs-log p{margin:0;max-width:86%;padding:10px 14px;border-radius:4px 16px 16px 16px;background:var(--paper);white-space:pre-line;overflow-wrap:anywhere}'
    + '.cs-log p.me{align-self:flex-end;border-radius:16px 4px 16px 16px;background:var(--ink);color:#fff}'
    + '.cs-log p.memo{background:var(--sand);font-size:0.88rem;user-select:all;-webkit-user-select:all}'
    + '.cs-acts,.cs-chips{display:flex;flex-wrap:wrap;gap:6px;max-width:100%}.cs-chips{padding:2px 0 8px}'
    + '.cs-acts a,.cs-acts button{display:inline-flex;align-items:center;min-height:42px;padding:0 15px;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);font:500 0.92rem/1.3 var(--font-kr);cursor:pointer}'
    + '.cs-acts .k{border-color:#fee500;background:#fee500;color:#191919}'
    + '.cs-chips button{min-height:38px;padding:0 13px;border:1px solid #c9c0b4;border-radius:999px;background:none;color:var(--ink);font:400 0.88rem/1.2 var(--font-kr);cursor:pointer}'
    + '.cs-sheet{align-self:stretch;display:grid;gap:10px;padding:14px;border-radius:14px;background:var(--paper)}'
    + '.cs-sheet label{display:grid;gap:4px;font-size:0.84rem;line-height:1.4;color:var(--soft)}.cs-sheet .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}'
    + '.cs-sheet input,.cs-sheet select,.cs-sheet textarea{width:100%;min-width:0;box-sizing:border-box;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font:400 16px/1.5 var(--font-kr)}'
    + '.cs-sheet textarea{min-height:88px;padding:10px 12px;resize:vertical}.cs-sheet a{display:flex;justify-content:center;align-items:center;min-height:48px;border-radius:12px;background:#fee500;color:#191919;font-weight:500}'
    + '.cs-sheet small{font-size:0.8rem;line-height:1.5;color:var(--soft)}'
    + '.cs-in{display:grid;grid-template-columns:minmax(0,1fr) 62px;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--paper);box-shadow:0 -1px 0 var(--line)}'
    + '.cs-in input{height:46px;min-width:0;padding:0 14px;border:1px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);font:400 16px/1 var(--font-kr)}'
    + '.cs-in button{border:0;border-radius:12px;background:var(--ink);color:#fff;font:500 0.95rem/1 var(--font-kr);cursor:pointer}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var style = el('style'); style.textContent = css; document.head.appendChild(style);

  var btn = el('button', 'cs-btn'); btn.type = 'button'; btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v11H10.5L6 20v-3.5H4z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" stroke-width="2.2"/></svg>문의';
  var box = el('div', 'cs'); box.hidden = true; box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '리빙쇼 Shop 문의');
  var top = el('div', 'cs-top'), head = el('div'), x = el('button', 'cs-x', '×'); x.type = 'button'; x.setAttribute('aria-label', '문의 창 닫기');
  head.appendChild(el('b', '', '리빙쇼 Shop 문의')); head.appendChild(el('small', '', '자동 답변 24시간 · 담당자 상담 ' + HOURS));
  top.appendChild(head); top.appendChild(x);
  var log = el('div', 'cs-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
  var form = el('form', 'cs-in'), input = el('input'), send = el('button', '', '보내기');
  input.type = 'text'; input.maxLength = 200; input.autocomplete = 'off'; input.enterKeyHint = 'send'; input.placeholder = '궁금한 점을 적어 주세요'; input.setAttribute('aria-label', '문의 내용');
  form.appendChild(input); form.appendChild(send);
  [top, log, form].forEach(function (e) { box.appendChild(e); });
  document.body.appendChild(btn); document.body.appendChild(box);

  /* never float on top of the order buttons or the Contact buttons (Contact has its own inquiry button) */
  var rows = document.querySelectorAll('#cta, #contact .links');
  function step() {
    btn.classList.toggle('away', [].some.call(rows, function (r) { r = r.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }));
  }
  ['scroll', 'resize', 'load'].forEach(function (e) { window.addEventListener(e, step, { passive: true }); }); step();

  function add(e) { log.appendChild(e); return e; }
  function chips(ids, noPerson) {
    log.querySelectorAll('.cs-chips').forEach(function (c) { c.remove(); });        // only the newest suggestions stay
    var row = el('div', 'cs-chips');
    ids.forEach(function (id) {
      var b = el('button', '', TOPICS[id].chip); b.type = 'button';
      b.addEventListener('click', function () { say(TOPICS[id].chip, [topicAnswer(id, ctx)]); });
      row.appendChild(b);
    });
    if (ids !== FIRST && ids.indexOf('human') < 0 && !noPerson) { var p = el('button', '', TOPICS.human.chip); p.type = 'button'; p.addEventListener('click', function () { say(TOPICS.human.chip, [topicAnswer('human', ctx)]); }); row.appendChild(p); }
    if (ids !== FIRST) { var all = el('button', '', '전체 질문'); all.type = 'button'; all.addEventListener('click', function () { chips(FIRST); log.scrollTop = log.scrollHeight; }); row.appendChild(all); }
    add(row);
  }

  /** The old synchronous copy first: in-app browsers (Instagram) and a tab that is just losing focus to Kakao can refuse the new one. */
  function copy(text, done) {
    var ta = el('textarea'), back = document.activeElement, ok = false;
    ta.value = text; ta.readOnly = true; ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px';
    box.appendChild(ta); ta.focus({ preventScroll: true }); ta.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); if (back && back.focus) back.focus({ preventScroll: true });
    if (ok || !navigator.clipboard) done(ok);
    else navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
  }
  function picked() { return touched && document.getElementById('sumText') ? document.getElementById('sumText').textContent : ''; }
  /** Copies the text and shows it, so it can still be copied by hand. Runs inside the click, so the copy is allowed. */
  function deliver(text) {
    var note = el('p', '', '아래 내용을 복사하고 있어요.');
    chips(FIRST.slice(0, 3)); var last = log.lastChild;
    log.insertBefore(note, last); log.insertBefore(el('p', 'memo', text), last);
    function done(ok) {
      note.textContent = (ok ? '아래 내용을 복사했어요. 카카오톡 채팅창에 붙여 넣어 보내 주세요.' : '자동 복사가 안 됐어요. 아래 내용을 길게 눌러 복사한 뒤 카카오톡에 붙여 넣어 주세요.')
        + (isOpen(Date.now()) ? '' : ' 지금은 담당자 상담 시간이 아니에요. 보내 두시면 다음 상담일(' + HOURS + ')에 확인하고 답해 드려요.');
      log.scrollTop = log.scrollHeight;
    }
    copy(text, done);
  }
  function handOver(formLines, after) { ctx.form = formLines; ctx.after = after; ctx.order = picked(); deliver(memo(ctx)); }

  function field(label, input) { var l = el('label', '', label); l.appendChild(input); return l; }
  function pick(options, value) { var s = el('select'); options.forEach(function (o) { s.appendChild(el('option', '', o)); }); s.value = value; return s; }
  function text_(type, hint, auto, max) { var i = el('input'); i.type = type; i.placeholder = hint; i.autocomplete = auto; i.maxLength = max; return i; }
  /** The form a visitor can leave at any hour. It only writes the message; the visitor sends it in Kakao. */
  function sheet(how) {
    log.querySelectorAll('.cs-sheet').forEach(function (e) { e.remove(); });
    var f = el('div', 'cs-sheet');
    var kind = pick(KINDS, KINDS[0]), name = text_('text', '홍길동', 'name', 30), phone = text_('tel', '010-0000-0000', 'tel', 20);
    var way = pick(['카카오톡', '전화'], how), when = text_('text', '평일 오후 2시쯤', 'off', 40), body = el('textarea');
    phone.value = ctx.phone; body.maxLength = 500; body.placeholder = '궁금한 점이나 필요한 것을 적어 주세요'; body.value = ctx.real.slice(-2).join(' / ');
    var two = el('div', 'two'), two2 = el('div', 'two'), go = el('a', '', '복사하고 카카오톡 열기'), rule = '적으신 내용은 이 홈페이지에 저장되지 않아요. 카카오톡으로 보내 주셔야 담당자가 볼 수 있어요.', hint = el('small', '', rule);
    two.appendChild(field('성함', name)); two.appendChild(field('연락처', phone));
    two2.appendChild(field('답 받을 방법', way)); two2.appendChild(field('편한 시간', when));
    go.href = KAKAO; go.target = '_blank'; go.rel = 'noopener';
    go.addEventListener('click', function (e) {
      var need = way.value === '전화' && !phone.value.trim() ? phone : !body.value.trim() ? body : null;
      if (need) { e.preventDefault(); hint.textContent = need === phone ? '전화를 받으실 번호를 적어 주세요.' : '문의하실 내용을 적어 주세요.'; need.focus(); return; }
      hint.textContent = rule;
      ctx.order = picked();
      deliver(sheetMemo(ctx, { kind: kind.value, name: name.value.trim(), phone: phone.value.trim(), how: way.value, when: when.value.trim(), text: body.value.trim() }));
    });
    [field('문의 종류', kind), two, two2, field('내용', body), go, hint].forEach(function (e) { f.appendChild(e); });
    return f;
  }

  function actions(r) {
    var row = el('div', 'cs-acts'), a;
    if (r.fill) {
      a = el(widthBox ? 'button' : 'a', '', '이 크기로 주문하기');
      if (widthBox) { a.type = 'button'; a.addEventListener('click', function () { setWidth(r.fill); close(); document.getElementById('order').scrollIntoView(); widthBox.focus({ preventScroll: true }); }); }
      else a.href = PRODUCT_URL + '?w=' + r.fill + '#order';
      row.appendChild(a);
    }
    if (r.link) {
      a = el('a', '', r.link[0]); a.href = r.link[1];
      if (widthBox && r.link[1].indexOf(PRODUCT_URL) === 0) { a.href = '#order'; a.addEventListener('click', close); }
      row.appendChild(a);
    }
    if (r.talk) {
      a = el('a', 'k', '카카오톡으로 문의'); a.href = KAKAO; a.target = '_blank'; a.rel = 'noopener';
      a.addEventListener('click', function () { handOver(r.form, r.after); });
      row.appendChild(a);
    }
    if (r.call || (r.talk && canCall(Date.now()))) { a = el('a', '', '전화'); a.href = 'tel:' + PHONE; a.setAttribute('aria-label', '전화 ' + PHONE); row.appendChild(a); }
    if (r.leave || (r.talk && !isOpen(Date.now()))) {
      a = el('button', '', '양식으로 남기기'); a.type = 'button';
      a.addEventListener('click', function () { say(TOPICS.leave.chip, [topicAnswer('leave', ctx)]); });
      row.appendChild(a);
    }
    if (row.firstChild) add(row);
  }

  function say(text, replies) {
    log.querySelectorAll('.cs-chips').forEach(function (c) { c.remove(); });
    var mine = add(el('p', 'me', text));
    ctx.asked.push(text);
    if (['human', 'leave', 'callback', 'hours', 'hello', 'thanks', 'nokakao', 'paste'].indexOf(replies[0].id) < 0) ctx.real.push(text);   // what the form starts with
    replies.forEach(function (r) { add(el('p', '', r.text)); });
    // one button row per turn: the parts the answers ask for, without showing Kakao twice
    var m = { fill: 0, link: null, talk: false, form: null, after: false, call: false, leave: false, sheet: '' }, next = [];
    replies.forEach(function (r) { m.fill = m.fill || r.fill; m.link = m.link || r.link; m.talk = m.talk || r.talk; m.form = m.form || r.form; m.after = m.after || r.after; m.call = m.call || r.call; m.leave = m.leave || r.leave; m.sheet = m.sheet || r.sheet; next = next.concat(r.next); });
    if (m.sheet) { m.talk = m.leave = false; m.call = m.sheet === '전화' && canCall(Date.now()); }        // the form has its own Kakao button
    actions(m);
    if (m.sheet) add(sheet(m.sheet));
    ctx.waiting = replies.some(function (r) { return r.ask; });
    var shown = replies.map(function (r) { return r.id; });
    next = next.filter(function (id, i) { return next.indexOf(id) === i && shown.indexOf(id) < 0 && !(id === 'size' && ctx.width); }).slice(0, 3);
    chips(next, shown.indexOf('human') >= 0);
    log.scrollTop = mine.offsetTop - log.offsetTop - 12;                            // keep the question in view, the answer below it
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = input.value.trim(); if (!t) return;
    input.value = ''; say(t, answer(t, ctx));
  });
  function open() {
    if (!log.firstChild) { add(el('p', '', hello(ctx))); chips(FIRST); }
    if (widthBox && !ctx.width) ctx.width = parseInt(widthBox.value, 10) || 0;       // already typed into the order form
    box.hidden = false; btn.hidden = true;
    (window.matchMedia('(pointer: fine)').matches ? input : box).focus({ preventScroll: true });   // no keyboard popping up on phones
  }
  function close() { box.hidden = true; btn.hidden = false; btn.focus({ preventScroll: true }); }
  btn.addEventListener('click', open); x.addEventListener('click', close);
  box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  document.querySelectorAll('[data-cs]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); open(); }); });
})();
