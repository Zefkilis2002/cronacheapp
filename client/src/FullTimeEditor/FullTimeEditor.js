import { usePhotoLayers } from '../filters/PhotoLayers';
import config from '../config';
import React, { useRef } from 'react';
import { useFullTimeState } from '../hooks/useFullTimeState';
import TabellinoControls from '../components/FullTimeComp/TabellinoControls/TabellinoControls';
import SetTeamOne from '../components/FullTimeComp/SetTeam/SetTeamOne';
import SetTeamTwo from '../components/FullTimeComp/SetTeam/SetTeamTwo';
import Toolbar from '../components/FullTimeComp/ToolBar/ToolBar';
import Canva from '../components/FullTimeComp/Canva/Canva';
import FlashscoreImport from '../components/FullTimeComp/FlashscoreImport/FlashscoreImport';
import './FullTimeEditor.css';
import { useProject } from '../hooks/useProject';

const FullTimeEditor = () => {
  const state = useFullTimeState();
  const source = state.instagramImage && state.instagramImage !== 'null'
    ? config.API_BASE_URL + '/proxy-image?url=' + encodeURIComponent(state.instagramImage)
    : state.userImage;
  const photo = usePhotoLayers(source, url => {
    state.setUserImage(url);
    state.setInstagramImage(null);
  }, state.imagePosition, state.imageScale);

  // Bozza automatica, annulla/ripeti e progetti.
  useProject('fulltime', {
    selectedTabellino: [state.selectedTabellino, state.setSelectedTabellino],
    userImage: [state.userImage, state.setUserImage],
    backgroundImages: photo.field,
    instagramImage: [state.instagramImage, state.setInstagramImage],
    instagramLink: [state.instagramLink, state.setInstagramLink],
    score1: [state.score1, state.setScore1],
    score2: [state.score2, state.setScore2],
    isPenaltyMatch: [state.isPenaltyMatch, state.setIsPenaltyMatch],
    penaltiesScore1: [state.penaltiesScore1, state.setPenaltiesScore1],
    penaltiesScore2: [state.penaltiesScore2, state.setPenaltiesScore2],
    scorersTeam1: [state.scorersTeam1, state.setScorersTeam1],
    scorersTeam2: [state.scorersTeam2, state.setScorersTeam2],
    selectedLogo1: [state.selectedLogo1, state.setSelectedLogo1],
    selectedLogo2: [state.selectedLogo2, state.setSelectedLogo2],
    uploadedLogo1: [state.uploadedLogo1, state.setUploadedLogo1],
    uploadedLogo2: [state.uploadedLogo2, state.setUploadedLogo2],
    logo1Position: [state.logo1Position, state.setLogo1Position],
    logo2Position: [state.logo2Position, state.setLogo2Position],
    logo1Scale: [state.logo1Scale, state.setLogo1Scale],
    logo2Scale: [state.logo2Scale, state.setLogo2Scale],
    competitionLogo: [state.competitionLogo, state.setCompetitionLogo],
    competitionLogoPosition: [state.competitionLogoPosition, state.setCompetitionLogoPosition],
    competitionLogoScale: [state.competitionLogoScale, state.setCompetitionLogoScale],
    score1Y: [state.score1Y, state.setScore1Y],
    score2Y: [state.score2Y, state.setScore2Y],
    imagePosition: [state.imagePosition, state.setImagePosition],
    imageScale: [state.imageScale, state.setImageScale]
  });

  const stageRef = useRef(null);
  const borderRef = useRef(null);

  return (
    <div className="App">
      <h1 className="page-title">FULL TIME CREATOR</h1>

      <Canva
        stageRef={stageRef}
        borderRef={borderRef}
        selectedTabellino={state.selectedTabellino}
        photo={photo.canvas}
        userImage={state.userImage}
        instagramImage={state.instagramImage}
        imagePosition={state.imagePosition}
        setImagePosition={state.setImagePosition}
        imageScale={state.imageScale}
        setImageScale={state.setImageScale} // Passato per pinch zoom
        handleDragEnd={state.handleDragEnd}
        handleTransform={state.handleTransform}
        selectedLogo1={state.selectedLogo1}
        selectedLogo2={state.selectedLogo2}
        uploadedLogo1={state.uploadedLogo1}
        uploadedLogo2={state.uploadedLogo2}
        logo1Position={state.logo1Position}
        logo2Position={state.logo2Position}
        logo1Scale={state.logo1Scale}
        logo2Scale={state.logo2Scale}
        competitionLogo={state.competitionLogo}
        competitionLogoPosition={state.competitionLogoPosition}
        competitionLogoScale={state.competitionLogoScale}
        handleCompetitionDragEnd={state.handleCompetitionDragEnd}
        score1={state.score1}
        score2={state.score2}
        score1Y={state.score1Y}
        score2Y={state.score2Y}
        scorersTeam1={state.scorersTeam1}
        scorersTeam2={state.scorersTeam2}
        isPenaltyMatch={state.isPenaltyMatch}
        penaltiesScore1={state.penaltiesScore1}
        penaltiesScore2={state.penaltiesScore2}
      />

      <div className="ce-tabs" role="tablist" aria-label="Sezioni del tabellino">
        {[
          ['general', 'Generale'],
          ['flashscore', 'Flashscore'],
          ['team1', 'Squadra 1'],
          ['team2', 'Squadra 2'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={state.activeTab === id}
            className={`ce-tab ${state.activeTab === id ? 'active' : ''}`}
            onClick={() => state.setActiveTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="tab-content">
        {state.activeTab === 'general' && (
          <TabellinoControls
            stageRef={stageRef}
            borderRef={borderRef}
            selectedTabellino={state.selectedTabellino}
            setSelectedTabellino={state.setSelectedTabellino}
            instagramLink={state.instagramLink}
            setInstagramLink={state.setInstagramLink}
            score1={state.score1}
            setScore1={state.setScore1}
            score2={state.score2}
            setScore2={state.setScore2}
            isPenaltyMatch={state.isPenaltyMatch}
            setIsPenaltyMatch={state.setIsPenaltyMatch}
            penaltiesScore1={state.penaltiesScore1}
            setPenaltiesScore1={state.setPenaltiesScore1}
            penaltiesScore2={state.penaltiesScore2}
            setPenaltiesScore2={state.setPenaltiesScore2}
            photo={photo.controls}
            competitionLogo={state.competitionLogo}
            setCompetitionLogo={state.setCompetitionLogo}
          />
        )}

        {state.activeTab === 'flashscore' && (
          <FlashscoreImport
            onMatchSelect={state.handleFlashscoreMatch}
            flashscoreData={state.flashscoreData}
            setFlashscoreData={state.setFlashscoreData}
          />
        )}

        {state.activeTab === 'team1' && (
          <SetTeamOne
            selectedLogo1={state.selectedLogo1}
            setSelectedLogo1={state.setSelectedLogo1}
            uploadedLogo1={state.uploadedLogo1}
            setUploadedLogo1={state.setUploadedLogo1}
            scorersTeam1={state.scorersTeam1}
            setScorersTeam1={state.setScorersTeam1}
          />
        )}

        {state.activeTab === 'team2' && (
          <SetTeamTwo
            selectedLogo2={state.selectedLogo2}
            setSelectedLogo2={state.setSelectedLogo2}
            uploadedLogo2={state.uploadedLogo2}
            setUploadedLogo2={state.setUploadedLogo2}
            scorersTeam2={state.scorersTeam2}
            setScorersTeam2={state.setScorersTeam2}
          />
        )}
      </div>

      <Toolbar
        moveLogo={state.moveLogo}
        resizeLogo={state.resizeLogo}
        increaseImageSize={state.increaseImageSize}
        decreaseImageSize={state.decreaseImageSize}
        setScore1Y={state.setScore1Y}
        setScore2Y={state.setScore2Y}
        showCompetition={state.selectedTabellino === 'general.png'}
      />
    </div>
  );
};

export default FullTimeEditor;