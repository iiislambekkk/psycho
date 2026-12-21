"""Optional Telegram adapter. Only explicit handoffs send a card."""
import json
from datetime import date, timedelta
import secrets
import sqlite3
from contextlib import closing
import sys
import threading
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent/"vendor"))
import qrcode


def api(token, method, **data):
    req = urllib.request.Request("https://api.telegram.org/bot"+token+"/"+method,
                                 json.dumps(data).encode(), {"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=18) as r:
            reply = json.load(r)
            if not reply["ok"]:
                raise ValueError()
            return reply["result"]
    except Exception:
        raise ValueError("Telegram недоступен. Проверьте токен, сеть и доступ бота к чату.") from None


def identify(token):
    if not token:
        raise ValueError("Добавьте TELEGRAM_BOT_TOKEN в .env и перезапустите сервер.")
    user = api(token,"getMe")
    if api(token,"getWebhookInfo").get("url"):
        raise ValueError("Бот уже использует webhook. Для «Баланса» нужен отдельный бот.")
    return user["username"]


def load(db):
    rev, raw = db.execute("SELECT rev,data FROM planner WHERE id=1").fetchone()
    return rev, json.loads(raw)


def commit(db, state):
    db.execute("UPDATE planner SET data=?,rev=rev+1 WHERE id=1",(json.dumps(state,ensure_ascii=False),))


def schema(db):
    db.execute("CREATE TABLE IF NOT EXISTS bindings(pid TEXT PRIMARY KEY, code TEXT UNIQUE, expiry INTEGER, chat INTEGER UNIQUE, account TEXT, trusted INTEGER DEFAULT 0)")
    db.execute("CREATE TABLE IF NOT EXISTS deliveries(tid TEXT PRIMARY KEY,pid TEXT,code TEXT UNIQUE,chat INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS polling(bot TEXT PRIMARY KEY,cursor INTEGER)")


def reconcile(db, old, new):
    schema(db)
    if not new or not new.get("telegram") or (old or {}).get("telegram")!=new.get("telegram"):
        db.execute("DELETE FROM bindings")
        db.execute("DELETE FROM deliveries")
        return
    people={p["id"]:p["name"] for p in new["people"]}
    for p in old["people"]:
        if people.get(p["id"])!=p["name"]:
            unlink(db,p["id"])
    after={t["id"]:t for t in new["tasks"]}
    def delivery_fields(t):
        # Internal discussion notes do not change the message or its buttons.
        return {k:v for k,v in (t or {}).items() if k not in ("review","situation")}
    for t in old["tasks"]:
        if delivery_fields(after.get(t["id"]))!=delivery_fields(t) or old["lead"]!=new["lead"]:
            db.execute("DELETE FROM deliveries WHERE tid=?",(t["id"],))


def unlink(db,pid):
    db.execute("DELETE FROM deliveries WHERE pid=?",(pid,))
    db.execute("DELETE FROM bindings WHERE pid=?",(pid,))


def survey_for(db,state,chat,code):
    binding=db.execute("SELECT pid FROM bindings WHERE chat=? AND trusted=1",(chat,)).fetchone()
    if not binding or not any(p["id"]==binding[0] for p in state["people"]):
        return None,None
    survey=next((s for s in state.get("surveys",[]) if s.get("open") and s["id"]==code),None)
    if survey:
        start=date.fromisoformat(survey["week"])
        if not any(t.get("event")==survey["event"] and start.isoformat()<=t.get("date","")<=(start+timedelta(days=6)).isoformat()
                   for t in state["tasks"]):
            survey=None
    return binding[0],survey


def incoming(db,u,state):
    if "message" in u:
        m=u["message"]
        chat=m.get("chat",{})
        who=m.get("from",{})
        if chat.get("type")!="private" or chat.get("id")!=who.get("id"):
            return
        text=m.get("text","")
        if text.startswith("/start project_"):
            code=text[len("/start project_"):]
            pid,survey=survey_for(db,state,chat["id"],code)
            result=dict(chat_id=chat["id"],text="Сбор закрыт или аккаунт не привязан. Уточните у координатора.")
            if survey:
                result["text"]=("Хотите участвовать в проекте «"+survey["event"][:160]+"»? Неделя с "+
                                date.fromisoformat(survey["week"]).strftime("%d.%m.%Y")+
                                ". Ответ увидит координатор. Конкретное поручение обсуждается отдельно.")
                result["reply_markup"]={"inline_keyboard":[[
                    {"text":title,"callback_data":"project_"+code+":"+value}
                    for value,title in [("yes","Интересно"),("no","Пропускаю"),("clear","Убрать ответ")]]]}
            return result
        if not text.startswith("/start "):
            return
        label=" ".join(filter(None,[who.get("first_name"),who.get("last_name"),
                                      "@"+who["username"] if who.get("username") else None]))
        db.execute("""UPDATE OR IGNORE bindings SET chat=?,account=?,code=NULL
            WHERE code=? AND expiry>? AND chat IS NULL""",
            (chat["id"],label,text[7:],time.time()))
        return
    q=u.get("callback_query",{})
    chat=q.get("message",{}).get("chat",{})
    if chat.get("type")!="private" or q.get("from",{}).get("id")!=chat.get("id"):
        return
    code,_,verb=q.get("data","").partition(":")
    if code.startswith("project_"):
        pid,survey=survey_for(db,state,chat["id"],code[8:])
        if not survey or verb not in ("yes","no","clear"):
            return "Сбор недоступен. Уточните у координатора."
        answers=survey.setdefault("answers",{})
        old=answers.get(pid)
        if verb=="clear":
            answers.pop(pid,None)
        else:
            answers[pid]=verb
        if answers.get(pid)!=old:
            commit(db,state)
        return {"yes":"Интерес отмечен","no":"Вы пропускаете проект","clear":"Ответ удалён"}[verb]
    row=db.execute("""SELECT d.tid,d.pid FROM deliveries d JOIN bindings b
         ON b.pid=d.pid AND b.chat=d.chat AND b.trusted=1 WHERE d.code=? AND d.chat=?""",
         (code,chat["id"])).fetchone()
    t=row and next((t for t in state["tasks"] if t["id"]==row[0] and t["owner"]==row[1]),None)
    if not t:
        return "Карточка устарела. Запросите новую у руководителя."
    if t["status"]=="offer" and verb=="yes":
        t["status"]="active"
        note="Поручение принято"
    elif t["status"]=="offer" and verb=="no":
        t.setdefault("declined",[]).append(t["owner"])
        t.update(status="draft",owner="")
        for key in ("review","support","contact","checked","actual","issue","beforeHelp"):
            t.pop(key,None)
        note="Предложение снято"
    elif t["status"] in ("offer","active") and verb=="help":
        t.update(beforeHelp=t["status"],status="help",issue="Коллега просит связаться лично.")
        note="Запрос на разговор передан"
    elif t["status"]=="active" and verb=="ready":
        t["status"]="ready"
        note="Результат ждёт проверки руководителя"
    else:
        return "Этот ответ уже не подходит к текущему этапу."
    if t["status"]!="active":
        db.execute("DELETE FROM deliveries WHERE tid=?",(t["id"],))
    t["response"]=note
    commit(db,state)
    return note


def handoff(db,token,state,data):
    t=next((t for t in state["tasks"] if t["id"]==data["task"]),None)
    if not t or t["status"] not in ("draft","offer","active"):
        raise ValueError("Поручение недоступно для отправки.")
    target=db.execute("SELECT chat FROM bindings WHERE pid=? AND trusted=1",(t["owner"],)).fetchone()
    if not target:
        raise ValueError("Сначала привяжите и подтвердите Telegram коллеги.")
    if target[0]!=data["recipient"]:
        raise ValueError("Получатель изменился. Проверьте привязку.")
    message=data["message"]
    if not message or len(message)>3900:
        raise ValueError("Сократите текст до 3900 символов.")
    code=secrets.token_urlsafe(16)
    offer=t["style"]==0 and t["status"]!="active"
    def button(text,verb):
        return dict(text=text,callback_data=code+":"+verb)
    buttons=[]
    if offer:
        buttons.append([button("Принимаю","yes"),button("Не смогу","no")])
    buttons.append([button("Обсудить лично","help"),button("Готово к проверке","ready")])
    api(token,"sendMessage",chat_id=target[0],text=message,reply_markup=dict(inline_keyboard=buttons),
        protect_content=True,link_preview_options=dict(is_disabled=True))
    db.execute("INSERT OR REPLACE INTO deliveries VALUES(?,?,?,?)",(t["id"],t["owner"],code,target[0]))
    t.update(status="offer" if offer else "active",response="Отправлено в Telegram")
    commit(db,state)


def action(path,token,data):
    op=data["op"]
    if op=="verify":
        return dict(bot=identify(token))
    with closing(sqlite3.connect(path,timeout=20)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        schema(db)
        rev,state=load(db)
        if not state or not state.get("telegram") or not token:
            raise ValueError("Включите Telegram в настройках.")
        if op!="contacts" and rev!=data["rev"]:
            raise ValueError("Обновите план. Состав команды или поручение изменились.")
        if op=="contacts":
            return dict(contacts={p:dict(chat=c,account=a,trusted=bool(b)) for p,c,a,b in
                        db.execute("SELECT pid,chat,account,trusted FROM bindings WHERE chat IS NOT NULL")},error=warning)
        if op=="send":
            handoff(db,token,state,data)
            return dict(rev=rev+1,state=state)
        pid=data["person"]
        if not any(p["id"]==pid for p in state["people"]):
            raise ValueError("Не найден профиль.")
        if op=="invite":
            code=secrets.token_urlsafe(20)
            if db.execute("SELECT 1 FROM bindings WHERE pid=? AND trusted=1",(pid,)).fetchone():
                raise ValueError("Сначала отключите прежнюю привязку.")
            db.execute("INSERT OR REPLACE INTO bindings(pid,code,expiry) VALUES(?,?,?)",
                       (pid,code,int(time.time())+900))
            url="https://t.me/"+state["telegram"]+"?start="+code
            qr=qrcode.QRCode(border=3)
            qr.add_data(url)
            return dict(url=url,qr=qr.get_matrix())
        if op=="confirm":
            if not db.execute("UPDATE bindings SET trusted=1 WHERE pid=? AND chat=? AND expiry>?",
                          (pid,data["recipient"],time.time())).rowcount:
                raise ValueError("Приглашение истекло. Создайте новое.")
        elif op=="unlink":
            unlink(db,pid)
        else:
            raise ValueError("Неизвестное действие.")
        return {}


warning=""
def listen(path,token):
    global warning
    verified=None
    while True:
        try:
            with closing(sqlite3.connect(path,timeout=20)) as db, db:
                _,s=load(db)
                bot=s and s.get("telegram")
                if bot:
                    schema(db)
                    db.execute("INSERT OR IGNORE INTO polling VALUES(?,0)",(bot,))
                    cursor=db.execute("SELECT cursor FROM polling WHERE bot=?",(bot,)).fetchone()[0]
            if not bot:
                verified=None
                time.sleep(3)
                continue
            if verified!=bot:
                verified=identify(token)
                if bot!=verified:
                    raise ValueError("Изменился бот. Повторите подключение.")
            batch=api(token,"getUpdates",timeout=10,offset=cursor,allowed_updates=["message","callback_query"])
            warning=""
            for u in batch:
                with closing(sqlite3.connect(path,timeout=20)) as db, db:
                    db.execute("BEGIN IMMEDIATE")
                    _,state=load(db)
                    if not state or state.get("telegram")!=bot:
                        break
                    if not db.execute("UPDATE polling SET cursor=? WHERE bot=? AND cursor<=?",
                                      (u["update_id"]+1,bot,u["update_id"])).rowcount:
                        continue
                    answer=incoming(db,u,state)
                if isinstance(answer,dict):
                    api(token,"sendMessage",**answer)
                elif answer:
                    api(token,"answerCallbackQuery",callback_query_id=u["callback_query"]["id"],text=answer)
        except Exception:
            warning="Нет связи с ботом. Проверьте сеть, токен и другие запущенные копии."
            time.sleep(8)


def start(path,token):
    if token:
        threading.Thread(target=listen,args=(path,token),daemon=True).start()

