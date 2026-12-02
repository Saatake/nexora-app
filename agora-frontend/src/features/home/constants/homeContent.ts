import { Award, FolderKanban, GraduationCap, Layers, Star, Trophy, Upload } from 'lucide-react';

export const homeNavLinks = [
  { label: 'Sobre', href: '#sobre' },
  { label: 'Recursos', href: '#recursos' },
  { label: 'Projetos', href: '#projetos' },
  { label: 'Como funciona', href: '#como-funciona' },
];

export const homeFeatures = [
  {
    icon: Layers,
    title: 'Documentação Rica',
    desc: 'Estruture projetos com blocos visuais, imagens, PDFs, links de repositório e participação detalhada da equipe.',
  },
  {
    icon: GraduationCap,
    title: 'Avaliação Docente',
    desc: 'Receba notas por critério e comentários construtivos diretamente dos professores das áreas temáticas.',
  },
  {
    icon: Trophy,
    title: 'Ranking e Selos',
    desc: 'Trabalhos bem avaliados conquistam selos acadêmicos e posição de destaque no ranking da instituição.',
  },
  {
    icon: FolderKanban,
    title: 'Histórico Centralizado',
    desc: 'Reúna desde projetos de primeiro semestre e UPXs até o TCC em um perfil acadêmico organizado.',
  },
];

export const homeSteps = [
  {
    step: '01',
    icon: Upload,
    title: 'Publique seu trabalho',
    desc: 'Cadastre título, resumo, área temática, equipe orientadora e anexe documentos ou imagens do projeto.',
  },
  {
    step: '02',
    icon: Star,
    title: 'Receba parecer qualificado',
    desc: 'Docentes da área avaliam o projeto em cinco critérios acadêmicos e registram feedbacks construtivos.',
  },
  {
    step: '03',
    icon: Award,
    title: 'Destaque sua trajetória',
    desc: 'Acompanhe métricas de evolução no dashboard, conquiste selos e compartilhe suas produções.',
  },
];
