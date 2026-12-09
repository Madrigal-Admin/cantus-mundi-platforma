// Unde duce o notificare: la cor (Adminii văd fișa corului, dirijorul pagina corului lui, aceeași adresă),
// la conturi (invitație folosită) sau la eveniment (aceeași adresă pentru Admini și dirijori).
// Folosit de clopoțel și de pagina Acasă.
export const destinatie = (n) =>
  n.tip === 'invitatie_folosita'
    ? '/platforma/conturi'
    : n.eveniment_id
      ? `/platforma/evenimente/${n.eveniment_id}`
      : n.tip?.startsWith('eveniment')
        ? '/platforma/evenimente'
        : n.cor_id
          ? `/platforma/coruri/${n.cor_id}`
          : null
