import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayKey, dayTitle, shiftDay, subjectOf } from './logic';
import { agenda, due, type Task } from './planner';
import { TEXTS } from './texts';
import type { Lang, State } from './types';
import { Button, C, Icon, Segments, styles, T } from './ui';

type Props = { tasks: Task[]; now: number; lang: Lang };
const row = {flexDirection:'row', alignItems:'center', gap:10} as const;
const input = {backgroundColor:C.card, borderColor:'#A1B0BB', borderWidth:1, borderRadius:14,
  paddingHorizontal:14, minHeight:50, color:C.ink, fontSize:16, fontFamily:'Onest_500Medium'};
const stamp = (x: Task) => x.date.split('-').reverse().join('.') + ' · ' + x.time;

export function Summary({tasks, now, lang, open}: Props & {open:()=>void}) {
  const a = agenda(tasks, now);
  const uz = lang === 'uz';
  const next = a.open[0];
  return <Pressable accessibilityRole="button" onPress={open} style={[styles.card,row,{marginHorizontal:20,marginTop:12,paddingVertical:14}]}>
    <View style={{backgroundColor:a.late.length ? C.peach : C.mint,padding:10,borderRadius:13}}>
      <Icon name="list" color={a.late.length ? C.orange : C.deep} size={21}/>
    </View>
    <View style={{flex:1,gap:3}}>
      <T w={700}>{uz?'Vazifalar':'Задачи'}{tasks.length ? '  ·  '+a.done.length+'/'+tasks.length : ''}</T>
      {next ? <>
        <T s={13} c={a.late.length ? C.red : C.green}>{uz?'Bugun':'Сегодня'} · {a.today.length}    {uz?'Kechikkan':'Просрочено'} · {a.late.length}</T>
        <T numberOfLines={1} s={13} c={C.soft}>{stamp(next)} · {next.title}</T>
      </> : <T s={13} c={C.soft}>{tasks.length ? (uz?'Barchasi bajarildi':'Всё выполнено') : (uz?'Test yoki topshiriq qo‘shish':'Добавить тест или задание')}</T>}
    </View>
    <Icon name="right" color={C.green} size={20}/>
  </Pressable>;
}

export function Planner({tasks, now, lang, state, save, allowed, allow, storageError, demo}: Props & {
  demo:boolean; state:State; save:(items:Task[])=>Promise<void>; allowed:boolean; allow:()=>void; storageError:boolean;
}) {
  const tr = (uz:string, ru:string) => lang==='uz' ? uz : ru;
  const t = TEXTS[lang];
  const today = dayKey(now);
  const [filter,setFilter] = useState<'open'|'today'|'done'>('open');
  const [draft,setDraft] = useState<Task|null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const a = agenda(tasks,now);
  const labels = {work:tr('Topshiriq','Задание'), test:tr('Test','Тест'), exam:tr('Imtihon','Экзамен')};
  const subjects = [...new Set(state.days.flatMap(d=>d.lessons.map(subjectOf)).filter(Boolean))];
  const edit = (x:Task|null) => {setError(''); setDeleting(false); setDraft(x);};
  const patch = (data:Partial<Task>) => {if(draft) setDraft({...draft,...data}); setError('');};
  const failed = tr('Telefon xotirasida xatolik. Qayta urinib ko‘ring.','Ошибка памяти устройства. Повторите попытку.');
  async function commit(next:Task[], focus?:Task) {
    if(busy || storageError) return;
    setBusy(true); setError('');
    try {
      await save(next);
      if(focus) setFilter(focus.done?'done':'open');
      edit(null);
    } catch {setError(failed);}
    finally {setBusy(false);}
  }
  function submit() {
    if(!draft) return;
    const item = {...draft,title:draft.title.trim(),subject:draft.subject.trim()};
    if(!item.title) return setError(tr('Vazifa nomini kiriting.','Введите название.'));
    if(!Number.isFinite(due(item))) return setError(tr('Vaqtni 18:30 shaklida kiriting.','Введите время в формате 18:30.'));
    if(!item.done && item.lead!==null && due(item)-item.lead*60000<=Date.now())
      return setError(tr('Eslatma vaqti o‘tgan. Vaqtni o‘zgartiring yoki eslatmani o‘chiring.','Время напоминания прошло. Измените время или отключите напоминание.'));
    commit([item,...tasks.filter(x=>x.id!==item.id)],item);
  }
  const warning = <T c={C.red} accessibilityLiveRegion="polite">{storageError?failed:error}</T>;
  const name = tr('Vazifa nomi','Название');
  const subject = tr('Fan (ixtiyoriy)','Предмет (необязательно)');
  const time = tr('Toshkent vaqti','Время Ташкента');
  const cancel = tr('Bekor qilish','Отмена');
  const remove = tr('O‘chirish','Удалить');
  const existing = tasks.some(x=>x.id===draft?.id);
  return <>
    <ScrollView contentContainerStyle={{padding:20,gap:14}}>
      <View style={styles.row}>
        <T w={800} s={29}>{tr('Reja','План')}</T>
        {!storageError && <Button busy={busy} title={tr('+ Vazifa','+ Задача')} height={44} onPress={()=>edit({
          id:String(Date.now()),title:'',subject:'',kind:'work',date:today,time:'23:59',done:false,lead:null
        })}/>}
      </View>
      <View style={{padding:18,borderRadius:20,backgroundColor:C.deep,gap:9}}>
        <View style={styles.row}>
          <T c={C.card} w={700} s={18}>{tr('Bajarildi','Выполнено')}</T>
          <T c={C.card} w={800} s={23}>{a.done.length} / {tasks.length}</T>
        </View>
        <View style={{height:7,borderRadius:6,backgroundColor:'#42746E'}}>
          <View style={{height:7,borderRadius:6,backgroundColor:C.gold,width:(100*a.done.length/(tasks.length||1))+'%' as `${number}%`}}/>
        </View>
        <T s={14} c={C.mint}>{tr('Bugun qolgan','Осталось на сегодня')} · {a.today.length}     {tr('Kechikkan','Просрочено')} · {a.late.length}</T>
      </View>
      <Segments<'open'|'today'|'done'> items={[[ 'open',tr('Faol','Активные')],['today',t.today],['done',tr('Tayyor','Готово')]]} value={filter} onChange={setFilter}/>
      {storageError || error ? warning : null}
      {!storageError && !a[filter].length && <View style={[styles.card,{paddingVertical:24,alignItems:'center',gap:10}]}>
        <Icon name={tasks.length?'check':'pen'} color={C.green}/>
        <T style={{textAlign:'center'}} c={C.soft}>{!tasks.length?tr('Birinchi vazifani «+ Vazifa» orqali kiriting.','Добавьте первую задачу кнопкой «+ Задача».'):filter==='today'?tr('Bugunga vazifa qolmadi.','На сегодня задач не осталось.'):filter==='done'?tr('Hali bajarilgan vazifa yo‘q.','Пока нет выполненных задач.'):tr('Barcha vazifalar bajarildi!','Все задачи выполнены!')}</T>
      </View>}
      {a[filter].map(x=>{
        const late = !x.done && due(x)<now;
        return <View key={x.id} style={[styles.card,row,{paddingVertical:12,paddingLeft:6,gap:4}]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={x.title} accessibilityState={{checked:x.done}} disabled={busy}
            onPress={()=>commit(tasks.map(y=>y.id===x.id?{...y,done:!y.done}:y))}
            style={{minWidth:46,minHeight:48,alignItems:'center',justifyContent:'center'}}>
            <View style={{width:24,height:24,borderRadius:8,borderColor:C.green,borderWidth:2,backgroundColor:x.done?C.green:C.card}}>
              {x.done && <Icon name="check" size={20} color={C.card}/>}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={()=>edit(x)} style={{flex:1,gap:4}}>
            <T c={C.green} w={700} s={13}>{[labels[x.kind],x.subject].filter(Boolean).join(' · ')}</T>
            <T w={700} s={17} style={{textDecorationLine:x.done?'line-through':'none'}}>{x.title}</T>
            <T c={late?C.red:C.soft} s={13}>{late?tr('Kechikkan · ','Просрочено · '):''}{stamp(x)}</T>
          </Pressable>
          <Icon name={x.lead!==null && !x.done && due(x)-x.lead*60000>now && allowed?'bell':'right'} size={17} color={C.soft}/>
        </View>;
      })}
      <T s={13} c={C.soft}>{demo ? t.demoExitText : tr('Shaxsiy reja faqat shu telefonda saqlanadi. Hisobdan chiqishda uni saqlash yoki o‘chirishni tanlaysiz.','Личный план хранится на этом устройстве. При выходе из аккаунта вы выберете, сохранить его или удалить.')}</T>
    </ScrollView>
    {draft && <Modal visible animationType="slide" onRequestClose={()=>{if(!busy) edit(null);}}>
      <SafeAreaView style={{flex:1,backgroundColor:C.ground}}>
        <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:12}}>
            <View style={styles.row}>
              <T w={800} s={22} style={{flexShrink:1}}>{existing?tr('Tahrirlash','Изменить'):tr('Yangi vazifa','Новая задача')}</T>
              <Button title={cancel} fg={C.green} bg="transparent" height={44} size={14} busy={busy} onPress={()=>edit(null)}/>
            </View>
            <Segments<Task['kind']> items={[['work',labels.work],['test',labels.test],['exam',labels.exam]]} value={draft.kind} onChange={kind=>patch({kind})}/>
            <TextInput style={input} accessibilityLabel={name} placeholder={name} placeholderTextColor={C.soft} value={draft.title} maxLength={150} onChangeText={title=>patch({title})}/>
            <TextInput style={input} accessibilityLabel={subject} placeholder={subject} placeholderTextColor={C.soft} value={draft.subject} onChangeText={subject=>patch({subject})}/>
            {!!subjects.length && <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8}}>
              {subjects.map(s=><Button key={s} title={s} height={44} size={13} bg={draft.subject===s?C.mint:C.card} fg={C.deep} onPress={()=>patch({subject:s})}/>)}
            </ScrollView>}
            <T w={700}>{tr('Muddat','Срок')} · {time}</T>
            <View style={[styles.card,styles.row,{paddingHorizontal:2,gap:0}]}>
              {[-1,0,1].map(i=>i===0?<View key={i} style={{flex:1,alignItems:'center'}}>
                <T s={14} w={700}>{dayTitle(draft.date,today,t)}</T>
                <T s={13} c={C.soft}>{draft.date.split('-').reverse().join('.')}</T>
              </View>:<Pressable key={i} accessibilityRole="button" accessibilityLabel={i<0?tr('Oldingi kun','Предыдущий день'):tr('Keyingi kun','Следующий день')} style={{padding:12}} onPress={()=>patch({date:shiftDay(draft.date,i)})}><Icon name={i<0?'left':'right'}/></Pressable>)}
            </View>
            <View style={row}>
              <TextInput style={[input,{flex:1,minWidth:0,textAlign:'center'}]} accessibilityLabel={time} value={draft.time} selectTextOnFocus maxLength={5} keyboardType="numbers-and-punctuation" onChangeText={v=>patch({time:/^\d{4}$/.test(v)?v.slice(0,2)+':'+v.slice(2):v})}/>
              <Button title={t.today} height={46} size={14} bg={C.idle} fg={C.deep} onPress={()=>patch({date:today})}/>
              <Button title={tr('+7 kun','+7 дн.')} height={46} size={14} bg={C.mint} fg={C.deep} onPress={()=>patch({date:shiftDay(draft.date,7)})}/>
            </View>
            {Platform.OS!=='web' && <>
              <T w={700}>{tr('Oldindan eslatish','Напомнить заранее')}</T>
              <Segments<string> items={[['off',tr('Yo‘q','Нет')],['60',tr('1 soat','1 час')],['1440',tr('1 kun','1 день')]]} value={String(draft.lead??'off')} onChange={v=>patch({lead:v==='off'?null:Number(v)})}/>
              {!allowed && draft.lead!==null && <Button title={tr('Bildirishnomalarga ruxsat berish','Разрешить уведомления')} onPress={allow}/>}
            </>}
            {!!error && warning}
            {!deleting && <Button title={tr('Saqlash','Сохранить')} busy={busy} onPress={submit}/>}
            {existing && (deleting ? <>
              <T w={700}>{tr('Vazifa o‘chirilsinmi?','Удалить задачу?')}</T>
              <Button busy={busy} title={remove} bg={C.red} onPress={()=>commit(tasks.filter(x=>x.id!==draft.id))}/>
              <Button busy={busy} title={cancel} bg={C.idle} fg={C.ink} onPress={()=>setDeleting(false)}/>
            </> : <Button busy={busy} title={remove} bg="transparent" fg={C.red} onPress={()=>setDeleting(true)}/>)}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>}
  </>;
}
