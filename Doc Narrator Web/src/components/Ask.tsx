import {useState} from 'react'
import {Dialog} from './Common'
import {retrieve} from '../intelligence/retrieve'
import type {RecordInfo} from '../data/store'
import {player} from '../audio/player'
export function Ask({doc,close}:{doc:RecordInfo,close:()=>void}){
 const [q,setQ]=useState('')
 const refs=retrieve(doc,q)
 return <Dialog title="Key passages" close={close}><div className="stack">
   <input placeholder="Find a topic" value={q} onChange={e=>setQ(e.target.value)}/>
   {refs.map(i=><button className="excerpt" onClick={()=>{player.jump(i,false);close()}} key={i}>{doc.parts[i].text}</button>)}
   {!refs.length&&<p>No matching passages found.</p>}
 </div></Dialog>
}
