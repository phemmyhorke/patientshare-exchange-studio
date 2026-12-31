// Authored synthetic, fixed fixtures. No real patient information, tokens, or imported chart content.
export const PATIENT = Object.freeze({name:'Alex Bennett',birthDate:'1967-08-14',id:'PS-DEMO-01'});
const r=(id,type,category,title,subtitle,date,source,details,restricted=false)=>Object.freeze({id,type,category,title,subtitle,date,source,details,restricted});
export const RECORDS=Object.freeze([
 r('routine-R','DocumentReference','Documents','Care coordination note','Routine referral summary','2026-12-12','Cedar Family Health','A fictional routine referral note prepared for a follow-up appointment.'),
 r('restricted-S','DocumentReference','Documents','Confidential counseling note','Separately restricted synthetic document','2026-12-12','Cedar Family Health','Fictional restricted-note content for testing selective disclosure only.',true),
 r('visit-1','Encounter','Visits','Primary care follow-up','Office visit','2026-12-12','Cedar Family Health','Fictional encounter. Follow-up questions documented for the next visit.'),
 r('obs-bp','Observation','Results','Blood pressure','124 / 78 mmHg','2026-12-12','Cedar Family Health','Systolic 124 mmHg, diastolic 78 mmHg. Source values only.'),
 r('obs-a1c','Observation','Results','Hemoglobin A1c','6.2 %','2026-11-19','Cedar Family Health','6.2 %. Source test result; no clinical interpretation.'),
 r('obs-a1c-2','Observation','Results','Hemoglobin A1c','6.4 %','2026-06-18','Cedar Family Health','6.4 %. Source test result; comparison only.'),
 r('med-1','MedicationRequest','Medications','Lisinopril','10 mg daily · recorded order','2026-10-03','Cedar Family Health','Medication order as recorded; does not confirm current use.'),
 r('med-2','MedicationRequest','Medications','Metformin','500 mg twice daily · recorded order','2026-09-10','Lakeside Specialist Clinic','Medication order as recorded; does not confirm current use.'),
 r('allergy-1','AllergyIntolerance','Allergies','Penicillin','Rash · recorded reaction','2026-09-10','Lakeside Specialist Clinic','Source-listed reaction: rash. Verify in a real clinical setting.'),
 r('cond-1','Condition','Conditions','Hypertension','Recorded condition','2025-03-17','Cedar Family Health','Synthetic diagnosis from source; no new inference.'),
 r('cond-2','Condition','Conditions','Prediabetes','Recorded condition','2026-06-18','Cedar Family Health','Synthetic diagnosis from source; no new inference.'),
 r('imm-1','Immunization','Immunizations','Influenza vaccination','Status: completed','2026-10-03','Cedar Family Health','Recorded vaccine administration.'),
 r('proc-1','Procedure','Procedures','Routine retinal examination','Status: completed','2026-09-10','Lakeside Specialist Clinic','Fictional procedure event.'),
]);
export const CATEGORIES=['All','Medications','Results','Conditions','Allergies','Visits','Documents','Immunizations','Procedures'];
export function evaluateSelection(selected,restrictedGranted){
 const req=new Set(selected);const permitted=RECORDS.filter(r=>req.has(r.id)&&(!r.restricted||restrictedGranted));
 const withheld=RECORDS.filter(r=>req.has(r.id)&&r.restricted&&!restrictedGranted);
 return {permitted,withheld};
}
export function createPacket(selected,restrictedGranted,{recipient,identity=false,createdAt,policyVersion,exchangeId=null}){
 const {permitted}=evaluateSelection(selected,restrictedGranted);if(!permitted.length)throw Error('Choose at least one permitted record');
 return {format:'PatientShare demo snapshot v1',synthetic:true,createdAt,recipient,policyVersion,exchangeId,patient:identity?{name:PATIENT.name,birthDate:PATIENT.birthDate}:null,records:permitted.map(({id,type,category,title,subtitle,date,source,details})=>({id,type,category,title,subtitle,date,source,details}))};
}
