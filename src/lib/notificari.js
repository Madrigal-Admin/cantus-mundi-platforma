// Unde duce o notificare: la cor (Adminii văd fișa corului, dirijorul pagina corului lui, aceeași adresă),
// la conturi (invitație folosită) sau la calendar (eveniment anulat în HUB). Folosit de clopoțel și de pagina Acasă.
export const destinatie = (n) =>
  n.tip === 'invitatie_folosita' ? '/platforma/conturi' : n.tip === 'eveniment_anulat' ? '/platforma/evenimente' : n.cor_id ? `/platforma/coruri/${n.cor_id}` : null
