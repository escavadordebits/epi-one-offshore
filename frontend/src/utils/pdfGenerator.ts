import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Movement } from '../types';

function formatDateBr(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('pt-BR');
  } catch {
    return iso.slice(0, 10);
  }
}

function addDaysBr(iso: string, days: number): string {
  try {
    const d = new Date(iso);
    d.setDate(d.getDate() + (days || 180));
    return d.toLocaleDateString('pt-BR');
  } catch {
    return '-';
  }
}

export function generateEpiTermPdf(movement: Movement): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Cabeçalho corporativo marítimo/offshore
  doc.setFillColor(10, 37, 64); // Navy #0A2540
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('EPI-ONE OFFSHORE | GESTÃO DE SST & SAP B1', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const titleLabel =
    movement.type === 'EXIT'
      ? 'TERMO DE RESPONSABILIDADE E FICHA DE ENTREGA DE EPI (NR-06 / NR-37)'
      : 'COMPROVANTE DE DEVOLUÇÃO / DESEMBARQUE DE EPI (NR-06 / NR-37)';
  doc.text(titleLabel, 14, 19);

  doc.setFontSize(8);
  doc.text(`Unidade / Embarcação: ${movement.unit}`, 14, 24.5);
  doc.text(`Emissão: ${new Date(movement.created_at).toLocaleString('pt-BR')}`, 142, 24.5);

  // Bloco de Dados do Colaborador
  doc.setTextColor(15, 23, 42);
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, 34, 182, 26, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('DADOS DO COLABORADOR / TRIPULANTE', 18, 40.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Nome: ${movement.employee_name}`, 18, 46.5);
  doc.text(`Matrícula: ${movement.employee_code}`, 130, 46.5);
  doc.text(`Cargo / Função: ${movement.employee_role}`, 18, 52);
  doc.text(`Unidade: ${movement.unit}`, 130, 52);
  doc.text(`Motivo: ${movement.reason}`, 18, 57.5);
  if (movement.wo_number) {
    doc.text(`WO: ${movement.wo_number}`, 130, 57.5);
  }

  // Tabela de EPIs
  const tableRows = movement.items.map((it) => [
    formatDateBr(movement.created_at),
    it.sap_item_code,
    it.name,
    `CA ${it.ca_number}`,
    movement.reason,
    String(it.quantity),
    movement.type === 'EXIT' ? addDaysBr(movement.created_at, it.lifespan_days) : 'Devolvido'
  ]);

  autoTable(doc, {
    startY: 65,
    head: [['Data', 'Cód. SAP', 'Descrição do EPI', 'Nº CA', 'Motivo', 'Qtd', 'Prev. Troca']],
    body: tableRows,
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [2, 132, 199], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 23 },
      2: { cellWidth: 58 },
      3: { cellWidth: 18 },
      4: { cellWidth: 33 },
      5: { cellWidth: 10, halign: 'center' },
      6: { cellWidth: 20 }
    }
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Termo Legal NR-06 / NR-37
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DECLARAÇÃO DE RESPONSABILIDADE (NR-06 / NR-37)', 14, finalY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const legalText =
    'Declaro para os devidos fins legais que recebi gratuitamente da empresa os Equipamentos de Proteção Individual (EPIs) relacionados acima, em perfeitas condições de uso e higienização, com Certificado de Aprovação (CA) válido. Comprometo-me a utilizá-los exclusivamente para as finalidades a que se destinam durante as atividades a bordo/em terra, zelar pela sua guarda e conservação, e comunicar imediatamente ao setor de SMS qualquer alteração ou dano que os torne impróprios para o uso, ciente das disposições da NR-06 e NR-37.';
  const splitLegal = doc.splitTextToSize(legalText, 182);
  doc.text(splitLegal, 14, finalY + 5);

  const sigY = finalY + 5 + splitLegal.length * 4 + 8;

  // Assinatura Digital
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, sigY, 95, 32, 2, 2);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Assinatura Digital do Colaborador (Coletada em Tela)', 18, sigY + 5);

  if (movement.signature_data_url && movement.signature_data_url.startsWith('data:image')) {
    try {
      doc.addImage(movement.signature_data_url, 'PNG', 18, sigY + 7, 86, 22);
    } catch {
      doc.text('[Assinatura registrada eletronicamente]', 18, sigY + 18);
    }
  } else {
    doc.text('[Assinatura não anexada]', 18, sigY + 18);
  }

  // Bloco de Rastreabilidade & SAP B1
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(114, sigY, 82, 32, 2, 2, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('RASTREABILIDADE & SAP B1', 118, sigY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`UUID: ${movement.id.slice(0, 24)}...`, 118, sigY + 12);

  const sapDocLabel = movement.sap_doc_num
    ? `DocNum SAP: ${movement.sap_doc_num} (Entry ${movement.sap_doc_entry})`
    : movement.integrate_sap
      ? `Status SAP: ${movement.sap_status} (Aguardando Sync)`
      : 'Integração SAP: Apenas Controle Local';

  doc.text(sapDocLabel, 118, sigY + 18);
  doc.text(`Status: ${movement.sap_status}`, 118, sigY + 24);

  // Foto da Entrega / Evidência localizada abaixo da assinatura
  if (movement.photo_data_url && movement.photo_data_url.startsWith('data:image')) {
    const photoY = sigY + 38;
    if (photoY + 52 > 285) {
      doc.addPage();
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(14, 18, 95, 56, 2, 2);
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Registro Fotográfico da Entrega / Evidência', 18, 23);
      try {
        doc.addImage(movement.photo_data_url, 'JPEG', 18, 25, 86, 46);
      } catch {
        doc.text('[Foto anexada]', 18, 45);
      }
    } else {
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(14, photoY, 95, 52, 2, 2);
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Registro Fotográfico da Entrega / Evidência', 18, photoY + 5);
      try {
        doc.addImage(movement.photo_data_url, 'JPEG', 18, photoY + 7, 86, 42);
      } catch {
        doc.text('[Foto anexada]', 18, photoY + 25);
      }
    }
  }

  const filename = `Termo_EPI_${movement.employee_code}_${movement.created_at.slice(0, 10)}.pdf`;
  doc.save(filename);
}
