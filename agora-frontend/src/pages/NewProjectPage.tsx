import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ImageCropModal from '@/components/ImageCropModal';
import { useNewProject } from '@/features/project-form/hooks/useNewProject';
import ProjectFormDocument from '@/features/project-form/components/ProjectFormDocument';
import ProjectFormBasicInfo from '@/features/project-form/components/ProjectFormBasicInfo';
import ProjectFormTeam from '@/features/project-form/components/ProjectFormTeam';
import ProjectFormDescription from '@/features/project-form/components/ProjectFormDescription';
import ProjectFormVideoPitch from '@/features/project-form/components/ProjectFormVideoPitch';
import ProjectFormFiles from '@/features/project-form/components/ProjectFormFiles';
import ProjectFormPrivacy from '@/features/project-form/components/ProjectFormPrivacy';
import ProjectContentBuilder from '@/features/project-form/components/ProjectContentBuilder';

const NewProjectPage = () => {
  const {
    title, setTitle,
    category, setCategory,
    summary, setSummary,
    description, setDescription,
    thematicArea, setThematicArea,
    tags, setTags,
    authorContribution, setAuthorContribution, authorRole, setAuthorRole,
    contentBlocks, setContentBlocks,
    videoPitchUrl, setVideoPitchUrl,
    videoPitchCaption, setVideoPitchCaption,
    advisor, setAdvisor,
    collaborators, setCollaborators,
    isPrivate, setIsPrivate,
    isSaving,
    isExtractingPdf,
    extractMessage,
    selectedPdfFile,
    handleSelectPrimaryPdf,
    handleExtractFromPdf,
    error,
    currentUser,
    fileUpload,
    handleSubmit,
  } = useNewProject();

  return (
    <AppShell
      title="Criar Novo Projeto"
      subtitle="Preencha as informações abaixo para publicar seu trabalho acadêmico."
      showSearch={false}
      headerActions={
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--agora-border)] bg-[var(--agora-panel)] text-sm font-medium text-[var(--agora-muted)] hover:text-[var(--agora-ink)] transition-colors"
        >
          <ArrowLeft size={15} />
          Voltar
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <ProjectFormDocument
          fileUrl={fileUpload.fileUrl}
          uploadedFileName={fileUpload.uploadedFileName}
          isUploading={fileUpload.isUploading}
          uploadError={fileUpload.uploadError}
          onSelectPdf={handleSelectPrimaryPdf}
          canExtractWithAi={Boolean(currentUser?.hasAiAccess)}
          isExtractingPdf={isExtractingPdf}
          extractMessage={extractMessage}
          onExtractWithAi={handleExtractFromPdf}
          selectedFile={selectedPdfFile}
        />

        <ProjectFormBasicInfo
          title={title} setTitle={setTitle}
          category={category} setCategory={setCategory}
          thematicArea={thematicArea} setThematicArea={setThematicArea}
          tags={tags} setTags={setTags}
        />

        <ProjectFormTeam
          collaborators={collaborators}
          setCollaborators={setCollaborators}
          excludeIds={currentUser?.id ? [currentUser.id] : []}
          advisor={advisor}
          setAdvisor={setAdvisor}
          authorContribution={authorContribution}
          setAuthorContribution={setAuthorContribution}
          authorRole={authorRole}
          setAuthorRole={setAuthorRole}
        />

        <ProjectFormDescription
          summary={summary} setSummary={setSummary}
          description={description} setDescription={setDescription}
        />

        <ProjectFormVideoPitch
          videoPitchUrl={videoPitchUrl}
          setVideoPitchUrl={setVideoPitchUrl}
          videoPitchCaption={videoPitchCaption}
          setVideoPitchCaption={setVideoPitchCaption}
        />

        <ProjectFormFiles
          coverPreview={fileUpload.coverPreview}
          isUploadingCover={fileUpload.isUploadingCover}
          coverInputRef={fileUpload.coverInputRef}
          onCoverFileSelected={fileUpload.handleCoverFileSelected}
          onRemoveCover={() => { fileUpload.setCoverPreview(null); fileUpload.setImageUrl(''); }}
        />

        <ProjectContentBuilder
          blocks={contentBlocks}
          onChange={setContentBlocks}
          uploadImage={fileUpload.uploadContentImage}
        />

        <ProjectFormPrivacy isPrivate={isPrivate} setIsPrivate={setIsPrivate} />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-start">
          <button
            type="submit"
            disabled={isSaving || fileUpload.isUploading}
            className="px-6 py-3 bg-[#0a5c2f] hover:bg-[#084925] disabled:opacity-60 text-white text-sm font-bold rounded-lg shadow-sm transition-colors"
          >
            {isSaving ? 'Publicando...' : 'Publicar projeto'}
          </button>
          <Link
            to="/projects"
            className="px-5 py-3 rounded-lg border border-[var(--agora-border)] bg-[var(--agora-panel)] text-sm font-semibold text-[var(--agora-muted)] hover:text-[var(--agora-ink)] text-center transition-colors"
          >
            Cancelar
          </Link>
        </div>
      </form>

      {fileUpload.cropSrc && (
        <ImageCropModal
          imageSrc={fileUpload.cropSrc}
          aspect={16 / 9}
          onConfirm={fileUpload.handleCropConfirm}
          onCancel={() => fileUpload.setCropSrc(null)}
        />
      )}
    </AppShell>
  );
};

export default NewProjectPage;
