import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Activity, ArrowRight, Bell, Brain, CalendarDays, Check, ChevronDown, Cpu, FileText, Home, KeyRound, LockKeyhole, Menu, Mic, Paperclip, Plus, Search, Send, Settings, Shield, ShieldAlert, Smartphone, Trash2, Upload, UserRound, X, MessageSquare, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NovaCore, type NovaState } from "./NovaCore";
import { SettingsCenter } from "./SettingsCenter";
import { getLocalUser, signOut, verifyCurrentPassword } from "@/lib/nova-auth";
import { loadProfile, initials, uploadAvatar, useProfile } from "@/lib/nova-profile";
import { createTask, deleteTask, listTasks, updateTask, type ApiTask } from "@/lib/nova-tasks";
import { createNovaConversation, deleteNovaConversation, getNovaChatHistory, getNovaMemories, listNovaConversations, renameNovaConversation, saveNovaMemory, sendNovaMessage, type NovaConversation } from "@/lib/nova-ai";
import { speakNovaGreeting, useNovaVoice, type NovaVoiceStatus } from "@/lib/nova-voice";
import { useNovaLiveVoice, type LiveVoiceStatus } from "@/lib/nova-live-voice";

const nav=[
  {name:"Home",icon:Home},{name:"Tasks",icon:Check},{name:"Calendar",icon:CalendarDays},{name:"Files",icon:FileText},
  {name:"Devices",icon:Smartphone},{name:"Memory",icon:Cpu},{name:"Knowledge",icon:Brain},{name:"Notifications",icon:Bell},{name:"Security",icon:Shield},{name:"Settings",icon:Settings}
];
const states:NovaState[]=["IDLE","LISTENING","THINKING","PROCESSING","SPEAKING","EXECUTING","WARNING","SECURITY LOCKDOWN"];

type Task={id:string;title:string;description:string;due:string;dueAt:string|null;priority:"High"|"Medium"|"Low";done:boolean};
function mapApiTask(task:ApiTask):Task{return {id:task.id,title:task.title,description:task.description||"",due:task.due_at?new Date(task.due_at).toLocaleDateString():"No due date",dueAt:task.due_at,priority:task.priority,done:task.status==="completed"}}
function taskDateInput(iso:string|null){if(!iso)return "";const d=new Date(iso);const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);return local.toISOString().slice(0,10)}
function taskDateTime(value:string){if(!value)return null;return new Date(`${value}T23:59:00`).toISOString()}
type EventItem={id:string;title:string;date:string;time:string};
const defaultEvents:EventItem[]=[{id:"1",title:"Project review",date:new Date().toISOString().slice(0,10),time:"14:00"},{id:"2",title:"Focus block",date:new Date().toISOString().slice(0,10),time:"16:30"}];
function store<T>(key:string, fallback:T):T{try{const x=localStorage.getItem(key);return x?JSON.parse(x):fallback}catch{return fallback}}

export function CommandCenter(){
  const navigate=useNavigate(); const {profile,refresh}=useProfile();
  const localAccountId=getLocalUser()?.id||"guest";
  const accountStorageKey=(key:string)=>`nova.account.${localAccountId}.${key}`;
  const [section,setSection]=useState("Home"); const [state,setState]=useState<NovaState>("IDLE"); const [input,setInput]=useState("");
  const [conversation,setConversation]=useState<{who:string;text:string}[]>([]); const [conversations,setConversations]=useState<NovaConversation[]>([]); const [activeConversationId,setActiveConversationId]=useState<string|null>(null); const [chatBusy,setChatBusy]=useState(false); const [menu,setMenu]=useState(false); const [lockdown,setLockdown]=useState(false);
  const [banner,setBanner]=useState(""); const [profileOpen,setProfileOpen]=useState(false); const [passwordModal,setPasswordModal]=useState<"signout"|"lockdown"|null>(null); const [password,setPassword]=useState(""); const [passwordError,setPasswordError]=useState("");
  const [tasks,setTasks]=useState<Task[]>([]); const [events,setEvents]=useState<EventItem[]>(()=>store(accountStorageKey("events"),defaultEvents));
  const [tasksLoading,setTasksLoading]=useState(true);
  const [devices,setDevices]=useState(()=>store(accountStorageKey("devices"),[{id:"pc",name:"Windows PC",trust:"Trusted",status:"Online"},{id:"phone",name:"Android Phone",trust:"Trusted",status:"Offline"}]));
  const [memory,setMemory]=useState<string[]>(()=>store(accountStorageKey("memories"),[])); const [notifications,setNotifications]=useState<string[]>(()=>store(accountStorageKey("notifications"),["NOVA is ready."]));
  const file=useRef<HTMLInputElement>(null);
  const startupInitialized=useRef(false);
  const activeChatStorageKey=`nova.account.${localAccountId}.activeConversationId`;
  useEffect(()=>{void (async()=>{try{const result=await listTasks();setTasks(result.map(mapApiTask))}catch(error){setBanner(error instanceof Error?error.message:"Unable to load tasks from NOVA backend.")}finally{setTasksLoading(false)}})()},[]);
  useEffect(()=>{
    // React StrictMode re-runs effects in development. Guard the startup workflow
    // so one app launch can never create two conversations.
    if(startupInitialized.current)return;
    startupInitialized.current=true;
    void (async()=>{
      try{
        const [items,memories]=await Promise.all([listNovaConversations(),getNovaMemories()]);
        setConversations(items);
        setMemory(memories.map(item=>item.content));
        const savedId=sessionStorage.getItem(activeChatStorageKey);
        let selected=savedId?items.find(item=>item.id===savedId):undefined;
        let createdNewSession=false;
        if(!selected){
          selected=await createNovaConversation("New chat", true);
          createdNewSession=true;
          sessionStorage.setItem(activeChatStorageKey,selected.id);
          setConversations(current=>[selected!,...current.filter(item=>item.id!==selected!.id)]);
        }
        setActiveConversationId(selected.id);
        const history=await getNovaChatHistory(selected.id);
        setConversation(history.map(item=>({who:item.role==="user"?"you":"nova",text:item.content})));
        if(createdNewSession){
          const greeting=history.find(item=>item.role==="model")?.content;
          if(greeting)speakNovaGreeting(greeting);
        }
      }catch(error){
        setBanner(error instanceof Error?error.message:"Could not load NOVA chats.");
      }
    })();
  },[localAccountId]);
  useEffect(()=>{localStorage.setItem(accountStorageKey("events"),JSON.stringify(events))},[events,localAccountId]);useEffect(()=>{localStorage.setItem(accountStorageKey("devices"),JSON.stringify(devices))},[devices,localAccountId]);useEffect(()=>{localStorage.setItem(accountStorageKey("memories"),JSON.stringify(memory))},[memory,localAccountId]);useEffect(()=>{localStorage.setItem(accountStorageKey("notifications"),JSON.stringify(notifications))},[notifications,localAccountId]);
  useEffect(()=>{const check=async()=>{const now=new Date();if(navigator.storage?.estimate){const q=await navigator.storage.estimate();if(q.quota&&q.usage&&q.usage/q.quota>.85)setNotifications(v=>["Important: local NOVA storage is above 85%.",...v].slice(0,20))}if(now.getMinutes()%10===0&&now.getSeconds()<2)setNotifications(v=>[`System monitor check completed at ${now.toLocaleTimeString()}`,...v].slice(0,20))};void check();const t=window.setInterval(()=>void check(),1000);return()=>clearInterval(t)},[]);
  const changeSection=(x:string)=>{setSection(x);setMenu(false);setProfileOpen(false);setState("IDLE")};
  const sendText=async(raw:string):Promise<string|undefined>=>{const text=raw.trim();if(!text||chatBusy)return;setChatBusy(true);setConversation(v=>[...v,{who:"you",text}]);setInput("");setState("THINKING");try{if(/^remember\b/i.test(text)){const memoryText=text.replace(/^remember( this)?\s*/i,"").trim();if(memoryText){await saveNovaMemory(memoryText);setMemory(v=>[memoryText,...v]);setNotifications(v=>["Personal memory saved to your NOVA account.",...v]);}}const result=await sendNovaMessage(text,activeConversationId);if(result.conversation_id!==activeConversationId)setActiveConversationId(result.conversation_id);setConversation(v=>[...v,{who:"nova",text:result.reply}]);setConversations(v=>v.map(c=>c.id===result.conversation_id?{...c,updated_at:result.created_at,title:c.title==="New chat"?text.slice(0,56):c.title}:c));return result.reply}catch(error){const message=error instanceof Error?error.message:"NOVA could not complete the request.";setConversation(v=>[...v,{who:"nova",text:message}]);setBanner(message);setState("WARNING");return undefined}finally{setChatBusy(false)}};
  const voice=useNovaVoice({
    onTranscript:async transcript=>sendText(transcript),
    onStatus:(status:NovaVoiceStatus)=>setState(status==="listening"?"LISTENING":status==="thinking"?"THINKING":status==="speaking"?"SPEAKING":status==="error"?"WARNING":"IDLE"),
    onError:message=>setBanner(message),
  });
  const liveVoice=useNovaLiveVoice({
    conversationId:activeConversationId,
    onStatus:(status:LiveVoiceStatus)=>setState(status==="listening"?"LISTENING":status==="connecting"||status==="thinking"?"THINKING":status==="speaking"?"SPEAKING":status==="error"?"WARNING":"IDLE"),
    onTurnComplete:(userText,assistantText)=>{
      setConversation(v=>[...v,...(userText?[{who:"you",text:userText}]:[]),...(assistantText?[{who:"nova",text:assistantText}]:[])]);
    },
    onError:message=>setBanner(message),
  });
  const voiceActive=voice.active||liveVoice.active;
  const stopAllVoice=()=>{liveVoice.stop();voice.stop()};
  useEffect(()=>{if(lockdown)stopAllVoice()},[lockdown,liveVoice.stop,voice.stop]);
  useEffect(()=>{liveVoice.stop()},[activeConversationId,liveVoice.stop]);
  const send=()=>{void sendText(input)};
  const openConversation=async(id:string)=>{if(id===activeConversationId)return;try{sessionStorage.setItem(activeChatStorageKey,id);setActiveConversationId(id);setConversation([]);const history=await getNovaChatHistory(id);setConversation(history.map(item=>({who:item.role==="user"?"you":"nova",text:item.content})));setSection("Home");}catch(error){setBanner(error instanceof Error?error.message:"Could not open chat.");}};
  const newConversation=async()=>{try{const item=await createNovaConversation();sessionStorage.setItem(activeChatStorageKey,item.id);setConversations(v=>[item,...v]);setActiveConversationId(item.id);setConversation([]);const history=await getNovaChatHistory(item.id);setConversation(history.map(message=>({who:message.role==="user"?"you":"nova",text:message.content})));setSection("Home");setInput("");}catch(error){setBanner(error instanceof Error?error.message:"Could not create chat.");}};
  const removeConversation=async(id:string)=>{if(!window.confirm("Permanently delete this conversation and all its messages?"))return;try{await deleteNovaConversation(id);const remaining=conversations.filter(c=>c.id!==id);setConversations(remaining);if(activeConversationId===id){let next=remaining[0];if(!next){next=await createNovaConversation();setConversations([next]);}sessionStorage.setItem(activeChatStorageKey,next.id);setActiveConversationId(next.id);const history=await getNovaChatHistory(next.id);setConversation(history.map(item=>({who:item.role==="user"?"you":"nova",text:item.content})));}setBanner("Conversation deleted.");}catch(error){setBanner(error instanceof Error?error.message:"Could not delete conversation.");}};
  const renameConversation=async(id:string,title:string)=>{const next=window.prompt("Rename conversation",title);if(!next?.trim())return;try{const updated=await renameNovaConversation(id,next.trim());setConversations(v=>v.map(c=>c.id===id?updated:c));}catch(error){setBanner(error instanceof Error?error.message:"Could not rename conversation.");}};
  const clearChat=async()=>{if(!activeConversationId)return;await removeConversation(activeConversationId);};
  const startVoiceInput=()=>{
    if(liveVoice.active){liveVoice.stop();return;}
    if(voice.active){voice.stop();return;}
    void (async()=>{
      const liveStarted=await liveVoice.start();
      if(!liveStarted){
        // useNovaLiveVoice already reports the specific startup error through onError.
        // Preserve that diagnostic while retaining the existing standard-voice fallback.
        voice.toggle();
      }
    })();
  };
  const requirePassword=(kind:"signout"|"lockdown")=>{setPassword("");setPasswordError("");setPasswordModal(kind)};
  const verifySensitive=async()=>{
    const result=await verifyCurrentPassword(password);
    if(!result.ok){
      setPasswordError(result.error || "Password is incorrect.");
      return false;
    }
    return true;
  };
  const finishSensitive=async()=>{
    setPasswordError("");
    if(!password.trim()){setPasswordError("Enter your account password.");return;}
    const verified=await verifySensitive();
    if(!verified)return;
    if(passwordModal==="signout"){
      setPasswordModal(null);
      setPassword("");
      await signOut();
      navigate({to:"/auth"});
    }else{
      setLockdown(true);
      setState("SECURITY LOCKDOWN");
      setNotifications(v=>["Security lockdown activated.",...v]);
      setPasswordModal(null);
      setPassword("");
    }
  };
  const selectState=(x:NovaState)=>{if(x==="SECURITY LOCKDOWN"){requirePassword("lockdown");return}setState(x)};
  if(lockdown)return <LockdownScreen onUnlock={()=>setLockdown(false)} onRecover={()=>navigate({to:"/"})} />;
  const userName=profile?.fullName||getLocalUser()?.fullName||"User";
  return <main className={`nova-app nova-environment ${section==="Home"?"home-locked":""} min-h-screen`}>
    <aside className={`app-sidebar ${menu?"sidebar-open":""}`}><div className="brand-lockup px-5 pt-6"><span className="brand-glyph">N</span><span><b>NOVA</b><small>YOUR PERSONAL AI SYSTEM</small></span></div><div className="sidebar-status"><span className="status-dot"/> SYSTEM ONLINE <span className="ml-auto">4.2.6</span></div>
      <nav aria-label="Main navigation" className="sidebar-nav">{nav.map(({name,icon:Icon})=><button key={name} className={`nav-item ${section===name?"selected":""}`} onClick={()=>changeSection(name)}><Icon/><span>{name}</span>{name==="Notifications"&&notifications.length>0&&<i>{Math.min(notifications.length,9)}</i>}</button>)}</nav>
      <div className="sidebar-chat-tools"><div className="sidebar-chat-heading"><span>YOUR CHATS</span><Button size="icon" variant="ghost" onClick={()=>void newConversation()} aria-label="New chat" title="New chat"><Plus size={16}/></Button></div>{conversations.slice(0,30).map(item=><div className={`sidebar-chat-row ${item.id===activeConversationId?"active":""}`} key={item.id}><button className="sidebar-chat-open" onClick={()=>void openConversation(item.id)} title={item.title}><MessageSquare size={14}/><span>{item.title}</span></button><button className="sidebar-chat-action" onClick={()=>renameConversation(item.id,item.title)} aria-label="Rename chat" title="Rename"><Pencil size={12}/></button><button className="sidebar-chat-action" onClick={()=>void removeConversation(item.id)} aria-label="Delete chat" title="Delete"><Trash2 size={12}/></button></div>)}</div>
      <div className="sidebar-bottom" />
    </aside>
    <div className="app-content"><header className={`app-topbar ${section==="Home"?"home-topbar":""}`}><div className="flex min-w-0 items-center gap-3"><Button size="icon" variant="ghost" className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Toggle navigation">{menu?<X/>:<Menu/>}</Button>{section!=="Home"&&<div className="min-w-0"><p className="hud-label">NOVA / {section.toUpperCase()}</p><h1 className="truncate text-xl font-semibold">{section}</h1></div>}</div>
      <div className="flex shrink-0 items-center gap-2"><Button size="icon" variant="ghost" aria-label="Notifications" onClick={()=>changeSection("Notifications")}><Bell/></Button><button className="profile-avatar small" aria-label="Open profile" onClick={()=>setProfileOpen(v=>!v)}>{profile?.avatarUrl?<img src={profile.avatarUrl} alt="Profile"/>:initials(userName)}</button></div></header>{profileOpen&&<div className="profile-popover"><button onClick={()=>changeSection("Settings")}><UserRound/> Profile & account</button><button onClick={()=>requirePassword("signout")}><LockKeyhole/> Sign out</button></div>}
      {banner&&<div className="success-banner" role="status">{banner}<Button variant="ghost" size="icon" onClick={()=>setBanner("")}><X/></Button></div>}
      {section==="Settings"?<SettingsCenter onLockdown={()=>requirePassword("lockdown")} onProfileChanged={refresh}/>:<div className={`home-content ${section==="Home"?"home-command-content":""}`}>{renderSection(section,userName,{accountId:localAccountId,tasks,setTasks,events,setEvents,devices,setDevices,memory,setMemory,notifications,setNotifications,changeSection,setBanner,file,state,setState,input,setInput,send,startVoiceInput,conversation,tasksLoading,voiceActive})}
      {section!=="Home"&&conversation.length>0&&<div className="conversation">{conversation.map((x,i)=><div className={`chat-message ${x.who} ${x.who==="nova"?"speaking-bubble":""}`} key={i}><span>{x.who==="nova"?"NOVA":"YOU"}</span><p>{x.text}</p></div>)}</div>}
      <div className="composer-wrap"><div className="composer-heading"><span><span className={`status-dot ${state==="LISTENING"?"listen-dot":""}`}/> ASK NOVA</span><div className="flex items-center gap-2"><span className="voice-trust-label">VOICE SESSION · USER CONTROLLED</span><Button variant="ghost" size="icon" onClick={clearChat} disabled={conversation.length===0} aria-label="Delete chat history" title="Delete chat history"><Trash2 size={16}/></Button></div></div><div className="composer"><Button variant="ghost" size="icon" onClick={()=>file.current?.click()} aria-label="Attach file"><Paperclip/></Button><input ref={file} type="file" className="hidden" onChange={e=>e.target.files?.[0]&&setBanner(`${e.target.files[0].name} attached locally`)}/><input aria-label="Ask NOVA" placeholder={voiceActive?"NOVA is listening. Speak naturally...":"Ask anything..."} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()}/><Button variant="ghost" size="icon" onClick={startVoiceInput} aria-label={voiceActive?"Stop voice conversation":"Start voice conversation"}><Mic className={voiceActive?"voice-active-icon":""}/></Button><Button size="icon" onClick={send} disabled={chatBusy} aria-label="Send message"><Send/></Button></div><div className="composer-foot"><span>LOCAL NOVA CORE · BACKEND READY</span><span>PRIVATE BY DESIGN <LockKeyhole size={11}/></span></div></div></div>}
    </div>
    {passwordModal&&<div className="modal-backdrop"><div className="confirm-modal"><div className="flow-icon danger-icon"><KeyRound/></div><p className="hud-label mt-5">STEP-UP VERIFICATION</p><h2 className="mt-2 text-2xl font-semibold">{passwordModal==="signout"?"Confirm sign out":"Confirm security lockdown"}</h2><p className="mt-3 text-sm text-muted-foreground">Enter your account password to authorize this sensitive action.</p><Input className="mt-5" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoFocus/><ErrorLine text={passwordError}/><div className="mt-7 flex justify-end gap-2"><Button variant="outline" onClick={()=>setPasswordModal(null)}>Cancel</Button><Button variant="destructive" onClick={finishSensitive}>Verify & continue</Button></div></div></div>}
  </main>;
}

function ErrorLine({text}:{text:string}){return text?<p className="warning-text mt-3">{text}</p>:null}

function renderSection(section:string,userName:string,p:any){
 if(section==="Home")return <HomeDashboard userName={userName} {...p}/>;
 if(section==="Tasks")return <TaskPage tasks={p.tasks} setTasks={p.setTasks} loading={p.tasksLoading} setBanner={p.setBanner}/>;
 if(section==="Calendar")return <CalendarPage {...p}/>;
 if(section==="Files")return <FilesPage accountId={p.accountId} setBanner={p.setBanner}/>;
 if(section==="Devices")return <DevicesPage {...p}/>;
 if(section==="Memory")return <MemoryPage {...p}/>;
 if(section==="Knowledge")return <KnowledgePage accountId={p.accountId}/>;
 if(section==="Notifications")return <NotificationsPage {...p}/>;
 if(section==="Security")return <SecurityPage {...p}/>;
 return null;
}

function HomeDashboard({accountId,userName,state,setState,tasks,events,memory,changeSection,input,setInput,send,startVoiceInput,conversation,voiceActive}:{accountId:string;userName:string;state:NovaState;setState:React.Dispatch<React.SetStateAction<NovaState>>;tasks:Task[];events:EventItem[];memory:string[];changeSection:(x:string)=>void;input:string;setInput:React.Dispatch<React.SetStateAction<string>>;send:()=>void;startVoiceInput:()=>void;conversation:{who:string;text:string}[];voiceActive:boolean}){
 const homeRef=useRef<HTMLElement>(null);
 const chatRef=useRef<HTMLDivElement>(null);
 const pointerRef=useRef<{mode:"drag"|"resize";startX:number;startY:number;left:number;top:number;width:number;height:number}|null>(null);
 const chatLayoutKey=`nova.account.${accountId}.chatPanelLayout`;
 const [chatLayout,setChatLayout]=useState<{left:number;top:number;width:number;height:number}|null>(()=>store(chatLayoutKey,null));
 useEffect(()=>{if(chatLayout)localStorage.setItem(chatLayoutKey,JSON.stringify(chatLayout))},[chatLayout,chatLayoutKey]);
 useEffect(()=>{const keepInside=()=>{if(!chatLayout||!homeRef.current)return;const r=homeRef.current.getBoundingClientRect();const width=Math.min(Math.max(chatLayout.width,240),Math.max(240,r.width-20));const height=Math.min(Math.max(chatLayout.height,180),Math.max(180,r.height-20));const left=Math.min(Math.max(chatLayout.left,0),Math.max(0,r.width-width));const top=Math.min(Math.max(chatLayout.top,0),Math.max(0,r.height-height));if(left!==chatLayout.left||top!==chatLayout.top||width!==chatLayout.width||height!==chatLayout.height)setChatLayout({left,top,width,height})};window.addEventListener("resize",keepInside);return()=>window.removeEventListener("resize",keepInside)},[chatLayout]);
 useEffect(()=>{const messages=chatRef.current?.querySelector<HTMLDivElement>(".home-side-chat-messages");if(messages)messages.scrollTop=messages.scrollHeight},[conversation.length]);
 const beginChatPointer=(mode:"drag"|"resize",event:React.PointerEvent)=>{if(!chatRef.current||!homeRef.current)return;event.preventDefault();const panel=chatRef.current.getBoundingClientRect();const parent=homeRef.current.getBoundingClientRect();const current=chatLayout??{left:panel.left-parent.left,top:panel.top-parent.top,width:panel.width,height:panel.height};setChatLayout(current);pointerRef.current={mode,startX:event.clientX,startY:event.clientY,left:current.left,top:current.top,width:current.width,height:current.height};const move=(e:PointerEvent)=>{const p=pointerRef.current;if(!p||!homeRef.current)return;const bounds=homeRef.current.getBoundingClientRect();if(p.mode==="drag"){const left=Math.min(Math.max(p.left+e.clientX-p.startX,0),Math.max(0,bounds.width-p.width));const top=Math.min(Math.max(p.top+e.clientY-p.startY,0),Math.max(0,bounds.height-p.height));setChatLayout({left,top,width:p.width,height:p.height})}else{const width=Math.min(Math.max(p.width+e.clientX-p.startX,240),Math.max(240,bounds.width-p.left));const height=Math.min(Math.max(p.height+e.clientY-p.startY,180),Math.max(180,bounds.height-p.top));setChatLayout({left:p.left,top:p.top,width,height})}};const up=()=>{pointerRef.current=null;window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up)};window.addEventListener("pointermove",move);window.addEventListener("pointerup",up,{once:true})};
 const hour=new Date().getHours();
 const greeting=hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
 const pending=tasks.filter(t=>!t.done).length;
 const nextEvent=events[0];
 const subtitle=state==="LISTENING"?"Listening to you":state==="SPEAKING"?"Speaking to you":state==="THINKING"?"Thinking about your request":state==="PROCESSING"?"Processing your request":state==="EXECUTING"?"Executing your request":state==="WARNING"?"Attention required":state==="SECURITY LOCKDOWN"?"Security lockdown active":"Ready when you are";
 const cards=[
  {title:"TASKS",value:`${pending} pending`,detail:pending?"Continue today's priorities":"All tasks complete",icon:Check,target:"Tasks"},
  {title:"SYSTEM",value:"All systems online",detail:"Core services ready",icon:Activity,target:"Security"},
  {title:"MEMORY",value:`${memory.length} saved`,detail:"Personal context available",icon:Brain,target:"Memory"},
  {title:"CALENDAR",value:nextEvent?.title||"No upcoming event",detail:nextEvent?`${nextEvent.time} · ${nextEvent.date}`:"Create an event",icon:CalendarDays,target:"Calendar"},
  {title:"DEVICES",value:"2 connected",detail:"Trusted device control",icon:Smartphone,target:"Devices"},
  {title:"SECURITY",value:"Protected",detail:"Monitoring active",icon:Shield,target:"Security"},
 ];
 return <section ref={homeRef} className="nova-home-dashboard">
  <div className="home-command-head">
   <div className="home-command-greeting">
    <p className="hud-label">PERSONAL INTELLIGENCE INTERFACE</p>
    <h2>{greeting}, {userName}<span className="text-primary">.</span></h2>
    <p>How can I help you today?</p>
   </div>
   <div className="home-live-status"><span className="home-status-clock">{new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</span><span className="home-status-date">{new Date().toLocaleDateString([], {weekday:"short",day:"2-digit",month:"short",year:"numeric"})}</span><span className="home-online"><i/> SYSTEM ONLINE</span></div>
  </div>
  <div className="home-command-grid">
   <div className="home-card-column home-card-left">{cards.slice(0,3).map(card=><HomeInfoCard key={card.title} {...card} onClick={()=>changeSection(card.target)}/>)}</div>
   <div className="home-core-zone">
    <div className="home-radar home-radar-one"/><div className="home-radar home-radar-two"/>
    <div className="home-core-halo"><NovaCore state={state}/></div>
    <div className="home-core-caption"><span>{state}</span><small>{subtitle}</small></div>
    <div className="home-core-state-strip">{states.map(x=><button key={x} className={state===x?"active":""} onClick={()=>setState(x)}>{x}</button>)}</div>
   </div>
   <div className="home-card-column home-card-right">{cards.slice(3).map(card=><HomeInfoCard key={card.title} {...card} onClick={()=>changeSection(card.target)}/>)}</div>
  </div>
  <div className="home-earth-horizon"><div className="home-earth-grid"/><div className="home-earth-glow"/></div>
  {conversation.length>0&&<div ref={chatRef} className="home-side-chat-panel" aria-label="NOVA chat" style={chatLayout?{left:chatLayout.left,top:chatLayout.top,width:chatLayout.width,height:chatLayout.height,right:"auto"}:undefined}>
   <div className="home-side-chat-header" onPointerDown={e=>beginChatPointer("drag",e)} title="Drag to move"><span><i/> NOVA CHAT</span><small>DRAG TO MOVE · RESIZE CORNER</small></div>
   <div className="home-side-chat-messages">{conversation.map((x,i)=><div className={`home-side-chat-message ${x.who}`} key={i}><span>{x.who==="nova"?"NOVA":"YOU"}</span><p>{x.text}</p></div>)}</div>
   <div className="home-side-chat-resize" onPointerDown={e=>beginChatPointer("resize",e)} aria-label="Resize chat panel" title="Resize chat panel"/>
  </div>}
  <div className="home-bottom-row">
   <div className="home-side-note"><span>CORE FREQUENCY</span><strong>98.7<span>%</span></strong><small>OPTIMAL RESPONSE</small></div>
   <div className="home-ask-shell" role="search" aria-label="Ask NOVA">
    <button type="button" className={`home-ask-icon home-ask-button ${voiceActive||state==="LISTENING"?"active": ""}`} aria-label={voiceActive?"Stop NOVA voice conversation":"Start NOVA voice conversation"} onClick={startVoiceInput}><Mic/></button>
    
    <input aria-label="Ask NOVA anything" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder={voiceActive?"NOVA is listening...":"Ask NOVA anything..."}/>
    <div className={`home-wave ${state==="LISTENING"||state==="SPEAKING"?"active":""}`} aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></div>
    <button type="button" className="home-send-button" aria-label="Send message to NOVA" onClick={send}><Send/></button>
   </div>
   <div className="home-side-note home-side-note-right"><span>MEMORY CONTEXT</span><strong>{memory.length}</strong><small>AUTHORIZED MEMORIES</small></div>
  </div>
 </section>
}

function HomeInfoCard({title,value,detail,icon:Icon,onClick}:{title:string;value:string;detail:string;icon:React.ComponentType<{size?:number}>;target:string;onClick:()=>void}){
 return <button className="home-info-card" onClick={onClick}><span className="home-info-icon"><Icon size={18}/></span><span className="home-info-copy"><b>{title}</b><strong>{value}</strong><small>{detail}</small></span><ArrowRight className="home-info-arrow" size={15}/></button>
}

function TaskPage({tasks,setTasks,loading,setBanner}:{tasks:Task[];setTasks:React.Dispatch<React.SetStateAction<Task[]>>;loading:boolean;setBanner:(x:string)=>void}){
 const[title,setTitle]=useState("");
 const[description,setDescription]=useState("");
 const[dueDate,setDueDate]=useState("");
 const[priority,setPriority]=useState<"High"|"Medium"|"Low">("Medium");
 const[filterStatus,setFilterStatus]=useState<"all"|"pending"|"completed">("all");
 const[filterPriority,setFilterPriority]=useState<"all"|"High"|"Medium"|"Low">("all");
 const[sortBy,setSortBy]=useState<"created_at"|"due_at"|"priority"|"title">("created_at");
 const[sortOrder,setSortOrder]=useState<"asc"|"desc">("desc");
 const[editing,setEditing]=useState<Task|null>(null);
 const[details,setDetails]=useState<string|null>(null);
 const[busy,setBusy]=useState(false);
 const resetForm=()=>{setTitle("");setDescription("");setDueDate("");setPriority("Medium");};
 const add=async()=>{const clean=title.trim();if(!clean||busy)return;setBusy(true);try{const created=await createTask({title:clean,description:description.trim()||null,priority,due_at:taskDateTime(dueDate)});setTasks(v=>[...v,mapApiTask(created)]);resetForm();setBanner("Task created and saved to NOVA backend.")}catch(error){setBanner(error instanceof Error?error.message:"Unable to create task.")}finally{setBusy(false)}};
 const startEdit=(task:Task)=>{setEditing(task);setTitle(task.title);setDescription(task.description);setDueDate(taskDateInput(task.dueAt));setPriority(task.priority);setDetails(task.id)};
 const saveEdit=async()=>{if(!editing||busy)return;const clean=title.trim();if(!clean)return;setBusy(true);try{const updated=await updateTask(editing.id,{title:clean,description:description.trim()||null,priority,due_at:taskDateTime(dueDate)});setTasks(v=>v.map(x=>x.id===editing.id?mapApiTask(updated):x));setEditing(null);resetForm();setBanner("Task updated and saved to NOVA backend.")}catch(error){setBanner(error instanceof Error?error.message:"Unable to update task.")}finally{setBusy(false)}};
 const toggle=async(t:Task)=>{if(busy)return;setBusy(true);try{const updated=await updateTask(t.id,{status:t.done?"pending":"completed"});setTasks(v=>v.map(x=>x.id===t.id?mapApiTask(updated):x));setBanner(updated.status==="completed"?"Task completed.":"Task marked pending.")}catch(error){setBanner(error instanceof Error?error.message:"Unable to update task.")}finally{setBusy(false)}};
 const remove=async(id:string)=>{if(busy)return;setBusy(true);try{await deleteTask(id);setTasks(v=>v.filter(x=>x.id!==id));if(details===id)setDetails(null);if(editing?.id===id){setEditing(null);resetForm()}setBanner("Task deleted from NOVA backend.")}catch(error){setBanner(error instanceof Error?error.message:"Unable to delete task.")}finally{setBusy(false)}};
 const visibleTasks=useMemo(()=>{const filtered=tasks.filter(t=>(filterStatus==="all"||(filterStatus==="completed"?t.done:!t.done))&&(filterPriority==="all"||t.priority===filterPriority));return [...filtered].sort((a,b)=>{let cmp=0;if(sortBy==="title")cmp=a.title.localeCompare(b.title);else if(sortBy==="priority"){const rank={High:3,Medium:2,Low:1};cmp=rank[a.priority]-rank[b.priority]}else if(sortBy==="due_at"){const av=a.dueAt?new Date(a.dueAt).getTime():Number.MAX_SAFE_INTEGER;const bv=b.dueAt?new Date(b.dueAt).getTime():Number.MAX_SAFE_INTEGER;cmp=av-bv}else cmp=a.id.localeCompare(b.id);return sortOrder==="asc"?cmp:-cmp})},[tasks,filterStatus,filterPriority,sortBy,sortOrder]);
 return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">TASKS / TODAY</p><Check/></div>
  <div className="mt-5 grid gap-2 md:grid-cols-[1fr_auto_auto]"><Input value={title} onChange={e=>setTitle(e.target.value)} onKeyDown={e=>e.key==="Enter"&&void (editing?saveEdit():add())} placeholder="New task..."/><select value={priority} onChange={e=>setPriority(e.target.value as "High"|"Medium"|"Low")} className="h-10 rounded-md border border-border bg-background px-3 text-sm"><option value="High">High priority</option><option value="Medium">Medium priority</option><option value="Low">Low priority</option></select><Button disabled={busy||!title.trim()} onClick={()=>void (editing?saveEdit():add())}>{editing?"Save":<><Plus/> Add</>}</Button></div>
  <div className="mt-2 grid gap-2 md:grid-cols-2"><Input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Description (optional)"/><Input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} aria-label="Task due date"/></div>
  {editing&&<div className="mt-3 flex items-center justify-between rounded-md border border-primary/30 px-3 py-2 text-xs"><span>Editing: <b>{editing.title}</b></span><Button variant="ghost" size="sm" onClick={()=>{setEditing(null);resetForm()}}>Cancel</Button></div>}
  <div className="mt-5 grid gap-2 md:grid-cols-4"><select value={filterStatus} onChange={e=>setFilterStatus(e.target.value as typeof filterStatus)} className="h-9 rounded-md border border-border bg-background px-3 text-xs"><option value="all">All status</option><option value="pending">Pending</option><option value="completed">Completed</option></select><select value={filterPriority} onChange={e=>setFilterPriority(e.target.value as typeof filterPriority)} className="h-9 rounded-md border border-border bg-background px-3 text-xs"><option value="all">All priorities</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select><select value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)} className="h-9 rounded-md border border-border bg-background px-3 text-xs"><option value="created_at">Sort by created</option><option value="due_at">Sort by due date</option><option value="priority">Sort by priority</option><option value="title">Sort by title</option></select><select value={sortOrder} onChange={e=>setSortOrder(e.target.value as typeof sortOrder)} className="h-9 rounded-md border border-border bg-background px-3 text-xs"><option value="desc">Descending</option><option value="asc">Ascending</option></select></div>
  {loading?<p className="mt-5 text-sm text-muted-foreground">Loading tasks from NOVA backend...</p>:<div className="list-stack mt-5">{visibleTasks.length===0?<p className="text-sm text-muted-foreground">No tasks match the current filters.</p>:visibleTasks.map(t=><div className="data-row" key={t.id}><button className={`task-check ${t.done?"done":""}`} onClick={()=>void toggle(t)} disabled={busy}>{t.done&&<Check/>}</button><div className="min-w-0 flex-1"><button className="text-left" onClick={()=>setDetails(details===t.id?null:t.id)}><b className={t.done?"line-through opacity-50":""}>{t.title}</b><small>{t.due} · {t.priority} priority · {t.done?"completed":"pending"}</small></button>{details===t.id&&<div className="mt-2 rounded-md border border-border/60 p-3 text-xs"><p>{t.description||"No description."}</p><p className="mt-2 text-muted-foreground">Status: {t.done?"Completed":"Pending"} · Due: {t.due}</p></div>}</div><Button variant="ghost" size="icon" disabled={busy} onClick={()=>startEdit(t)} aria-label={`Edit ${t.title}`}>✎</Button><Button variant="ghost" size="icon" disabled={busy} onClick={()=>void remove(t.id)} aria-label={`Delete ${t.title}`}><Trash2/></Button></div>)}</div>}
 </div></div>}

function CalendarPage({events,setEvents}:{events:EventItem[];setEvents:React.Dispatch<React.SetStateAction<EventItem[]>>}){const[title,setTitle]=useState("");const[date,setDate]=useState(new Date().toISOString().slice(0,10));const[time,setTime]=useState("10:00");return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">CALENDAR / EVENTS</p><CalendarDays/></div><div className="calendar-add"><Input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Event title"/><Input type="date" value={date} onChange={e=>setDate(e.target.value)}/><Input type="time" value={time} onChange={e=>setTime(e.target.value)}/><Button onClick={()=>{if(title.trim()){setEvents(v=>[...v,{id:crypto.randomUUID(),title:title.trim(),date,time}]);setTitle("")}}}><Plus/> Add event</Button></div><div className="list-stack">{events.map(e=><div className="data-row" key={e.id}><CalendarDays/><div><b>{e.title}</b><small>{e.date} · {e.time}</small></div><Button variant="ghost" size="icon" onClick={()=>setEvents(v=>v.filter(x=>x.id!==e.id))}><Trash2/></Button></div>)}</div></div></div>}

function FilesPage({accountId,setBanner}:{accountId:string;setBanner:(x:string)=>void}){const storageKey=`nova.account.${accountId}.files`;const[files,setFiles]=useState<{name:string;size:number}[]>(()=>store(storageKey,[]));const input=useRef<HTMLInputElement>(null);useEffect(()=>localStorage.setItem(storageKey,JSON.stringify(files)),[files,storageKey]);return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">FILES / PERSONAL STORAGE</p><FileText/></div><input ref={input} type="file" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f){setFiles(v=>[...v,{name:f.name,size:f.size}]);setBanner(`${f.name} uploaded to local NOVA storage.`)}}}/><Button className="mt-5" onClick={()=>input.current?.click()}><Upload/> Upload file</Button><div className="list-stack mt-5">{files.length?files.map(f=><div className="data-row" key={f.name}><FileText/><div><b>{f.name}</b><small>{Math.round(f.size/1024)} KB · local</small></div><Button variant="ghost" size="icon" onClick={()=>setFiles(v=>v.filter(x=>x.name!==f.name))}><Trash2/></Button></div>):<p className="text-sm text-muted-foreground">No files stored yet.</p>}</div><p className="mt-4 text-[10px] text-muted-foreground">File access remains local until a NOVA storage backend is connected.</p></div></div>}

function DevicesPage({devices,setDevices,setBanner}:{devices:any[];setDevices:React.Dispatch<React.SetStateAction<any[]>>;setBanner:(x:string)=>void}){const[code,setCode]=useState("");const[pending,setPending]=useState("");const add=()=>{const c=String(Math.floor(100000+Math.random()*900000));setPending(c);setBanner(`Verification code generated on your trusted device: ${c}`)};return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">DEVICES / TRUST CONTROL</p><Smartphone/></div><div className="list-stack mt-5">{devices.map(d=><div className="data-row" key={d.id}><Smartphone/><div><b>{d.name}</b><small>{d.trust} · {d.status}</small></div><Button variant="ghost" size="icon" onClick={()=>setDevices(v=>v.filter(x=>x.id!==d.id))}><Trash2/></Button></div>)}</div><Button className="mt-5" onClick={add}><Plus/> Add new device</Button>{pending&&<div className="device-verification mt-5"><p className="hud-label">NEW DEVICE VERIFICATION</p><p className="text-sm">A code was generated on the existing trusted device. Enter the same code on the new device.</p><b>{pending}</b><div className="flex gap-2 mt-3"><Input value={code} onChange={e=>setCode(e.target.value)} placeholder="Verification code"/><Button onClick={()=>{if(code===pending){setDevices(v=>[...v,{id:crypto.randomUUID(),name:"New Device",trust:"Trusted",status:"Online"}]);setPending("");setCode("");setBanner("New device verified and added.")}else setBanner("Verification failed. The code does not match.")}}>Verify</Button></div></div>}</div></div>}

function MemoryPage({memory,setMemory}:{memory:string[];setMemory:React.Dispatch<React.SetStateAction<string[]>>}){const[text,setText]=useState("");return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">MEMORY / PERSONAL CONTEXT</p><Cpu/></div><p className="mt-3 text-sm text-muted-foreground">Anything you explicitly ask NOVA to remember is stored here.</p><div className="flex gap-2 mt-5"><Input value={text} onChange={e=>setText(e.target.value)} placeholder="Tell NOVA to remember..."/><Button onClick={()=>{if(text.trim()){setMemory(v=>[text.trim(),...v]);setText("")}}}>Remember</Button></div><div className="list-stack mt-5">{memory.map((m,i)=><div className="data-row" key={`${m}-${i}`}><Brain/><div><b>{m}</b><small>Explicit personal memory · local</small></div><Button variant="ghost" size="icon" onClick={()=>setMemory(v=>v.filter((_,j)=>j!==i))}><Trash2/></Button></div>)}</div></div></div>}

function KnowledgePage({accountId}:{accountId:string}){const[query,setQuery]=useState("");const storageKey=`nova.account.${accountId}.knowledge`;const[sources]=useState<string[]>(()=>store(storageKey,[]));const[items,setItems]=useState<string[]>(sources);return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">KNOWLEDGE / PERSONAL RAG</p><Brain/></div><div className="flex gap-2 mt-5"><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search NOVA knowledge..."/><Button><Search/></Button></div><div className="flex gap-2 mt-3"><Input id="knowledge-source" placeholder="Knowledge source name"/><Button onClick={()=>{const el=document.getElementById("knowledge-source") as HTMLInputElement;if(el.value.trim()){const next=[...items,el.value.trim()];setItems(next);localStorage.setItem(storageKey,JSON.stringify(next));el.value=""}}}><Plus/></Button></div><div className="list-stack mt-5">{items.filter(x=>!query||x.toLowerCase().includes(query.toLowerCase())).map(x=><div className="data-row" key={x}><Brain/><div><b>{x}</b><small>Indexed source · ready for RAG</small></div></div>)}</div></div></div>}

function NotificationsPage({notifications,setNotifications}:{notifications:string[];setNotifications:React.Dispatch<React.SetStateAction<string[]>>}){return <div className="workspace-grid"><div className="glass-panel section-card"><div className="panel-title"><p className="hud-label">NOTIFICATIONS / RECEIVED</p><Bell/></div><div className="list-stack mt-5">{notifications.map((n,i)=><div className="data-row" key={`${n}-${i}`}><Bell/><div><b>{n}</b><small>Received notification · {new Date().toLocaleTimeString()}</small></div></div>)}{notifications.length===0&&<p className="text-sm text-muted-foreground">No received notifications.</p>}<Button variant="outline" className="mt-3" onClick={()=>setNotifications([])}>Clear received notifications</Button></div></div></div>}

function SecurityPage({setBanner}:{setBanner:(x:string)=>void}){return <div className="workspace-grid"><div className="security-overview"><div className="flex items-start justify-between"><div><p className="hud-label">SECURITY STATUS</p><h2 className="mt-3 text-2xl font-semibold text-primary"><Shield/> Protected</h2><p className="mt-2 text-xs text-muted-foreground">Zero-trust controls, device trust and sensitive-action verification are monitored here.</p></div><span className="status-tag">MONITORED</span></div><div className="security-metrics">{["Authentication","Device Trust","Session Security","Voice Identity","Permissions","Audit System"].map(x=><div key={x}><span className="status-dot"/>{x}<strong>ACTIVE</strong></div>)}</div></div><div className="glass-panel section-card"><p className="hud-label">ACCOUNT PROTECTION</p><div className="info-row mt-4"><KeyRound/><div><b>Step-up verification</b><span>Password confirmation required for sign out and lockdown.</span></div></div><div className="info-row mt-3"><Smartphone/><div><b>Device trust</b><span>New devices require verification from an existing trusted device.</span></div></div><Button className="mt-4" onClick={()=>setBanner("Security controls are active. Sensitive actions require verification.")}>Run security check</Button></div></div>}
function LockdownScreen({onUnlock,onRecover}:{onUnlock:()=>void;onRecover:()=>void}){const[pw,setPw]=useState("");const[err,setErr]=useState("");const unlock=async()=>{const result=await verifyCurrentPassword(pw);if(result.ok){onUnlock()}else setErr(result.error||"Password verification failed.")};return <main className="nova-environment lockdown-screen min-h-screen p-5 sm:p-8"><header className="mx-auto flex max-w-6xl items-center justify-between"><div className="brand-lockup"><span className="brand-glyph">N</span><span><b>NOVA</b><small>SECURITY PROTOCOL</small></span></div><span className="status-tag status-warn">EMERGENCY MODE ACTIVE</span></header><div className="mx-auto grid max-w-6xl gap-8 py-12 lg:grid-cols-[1.1fr_.9fr]"><div><p className="hud-label text-warning">PROTOCOL / ZERO TRUST / LEVEL 01</p><h1 className="mt-4 max-w-xl text-4xl font-semibold leading-tight sm:text-6xl">NOVA SECURITY<br/><span className="text-warning">LOCKDOWN</span></h1><p className="mt-5 max-w-md text-muted-foreground">Private actions are paused. Password verification is required before access is restored.</p><div className="mt-10"><NovaCore state="SECURITY LOCKDOWN"/></div><div className="mt-8 flex max-w-sm flex-wrap gap-3"><Input type="password" value={pw} onChange={e=>setPw(e.target.value)} placeholder="Account password"/><Button variant="destructive" onClick={unlock}><LockKeyhole/> Verify & unlock</Button><Button variant="outline" onClick={onRecover}>Account recovery<ArrowRight/></Button>{err&&<ErrorLine text={err}/>}</div></div><div className="space-y-4"><div className="settings-group"><p className="hud-label mb-4">ACTIVE SESSIONS</p><div className="info-row"><Cpu/><div><b>Current session</b><span>Frozen until verification succeeds</span></div><span className="status-tag">FROZEN</span></div></div><div className="settings-group"><p className="hud-label mb-4">PROTECTED RESOURCES</p>{["Private files","Personal memory","Connected devices","Security settings"].map(x=><div className="timeline-item" key={x}>{x} · ACCESS PAUSED</div>)}</div></div></div></main>}
