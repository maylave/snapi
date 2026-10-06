<!-- src/components/icons/IconUpload.vue -->
<template>
  <svg  class="h-10 w-auto icon-svg" viewBox="0 0 200 270" xmlns="http://www.w3.org/2000/svg">
            <path d="M 80 0 L 180 0 Q 200 0 200 20 L 200 230 Q 200 250 180 250 L 20 250 Q 0 250 0 230 L 0 80 Z" fill="#dcdcdc" />
            
            
            <path class="corner" d="M 0 80 L 80 0 L 80 80 Z" fill="#2eb5ff" />
            
           
            <g class="face">
              
              <circle class="blush" cx="50" cy="135" r="12" fill="#ff5e8c" filter="blur(3px)" />
              <circle class="blush" cy="135" cx="150" r="12" fill="#ff5e8c" filter="blur(3px)" />

             
              <circle class="eye left-eye" cx="75" cy="115" r="11" fill="#4a4a4a" />
              <circle class="eye right-eye" cx="125" cy="115" r="11" fill="#4a4a4a" />
              
             
              <path class="mouth" d="M 82 145 Q 100 162 118 145" stroke="#4a4a4a" stroke-width="7.5" fill="none" stroke-linecap="round" />
            </g>
            
            
            <g class="arrow">
              <path d="M 155 145 L 175 145 L 175 205 L 190 205 L 165 240 L 140 205 L 155 205 Z" fill="#2eb5ff" stroke="#2eb5ff" stroke-width="4" stroke-linejoin="round" />
            </g>
          </svg>
</template>

<style scoped>

.icon-svg {
  animation: floating 4s ease-in-out infinite;
  filter: drop-shadow(0px 20px 15px rgba(0, 0, 0, 0.05));
}

@keyframes floating {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}

.corner {
  transform-origin: 80px 80px;
  animation: flap 3s ease-in-out infinite;
}
@keyframes flap {
  0%, 100% { transform: scale(1) rotate(0deg); }
  50% { transform: scale(0.96) rotate(-2deg); }
}


.face {
  transform-origin: 100px 130px;
  animation: face-turn 6s infinite ease-in-out;
  transition: transform 0.3s ease;
}
@keyframes face-turn {
  0%, 15% { transform: rotate(0deg) translateX(0); }
  20%, 30% { transform: rotate(-3deg) translateX(-4px); } 
  35%, 45% { transform: rotate(3deg) translateX(4px); }   
  50%, 100% { transform: rotate(0deg) translateX(0); }
}


.eye {
  animation: eyes-complex 6s infinite;
}
.left-eye { transform-origin: 75px 115px; }
.right-eye { transform-origin: 125px 115px; }

@keyframes eyes-complex {
  0%, 15% { transform: translate(0, 0) scaleY(1); }
  20%, 30% { transform: translate(-6px, 0) scaleY(1); } 
  35%, 45% { transform: translate(6px, 0) scaleY(1); }  
  50%, 65% { transform: translate(0, 0) scaleY(1); }    
  67% { transform: scaleY(0.1); }                       
  69% { transform: scaleY(1); }
  71% { transform: scaleY(0.1); }                       
  73%, 100% { transform: scaleY(1); }
}

.arrow {
  transform-origin: 165px 240px; 
  animation: arrow-download 3s cubic-bezier(0.25, 1, 0.5, 1) infinite;
}

@keyframes arrow-download {
  0% { transform: translateY(-35px) scale(0.7, 1.3); opacity: 0; } 
  12% { transform: translateY(0) scale(1, 1); opacity: 1; }        
  18% { transform: translateY(0) scale(1.4, 0.7); }                
  25%, 70% { transform: translateY(0) scale(1, 1); }               
  78% { transform: translateY(-8px) scale(0.9, 1.1); }            
  88% { transform: translateY(40px) scale(0.5, 1.5); opacity: 0; } 
  100% { transform: translateY(40px) scale(0.5, 1.5); opacity: 0; }
}

.mouth {
  transform-origin: 100px 145px;
  transition: all 0.4s cubic-bezier(0.68, -0.55, 0.27, 1.55); 
}
.blush {
  opacity: 0;
  transition: opacity 0.4s ease;
}


.icon-container:hover .mouth {
  transform: scale(1.4) translateY(-3px);
  stroke: #ff5e8c; 
}
.icon-container:hover .blush {
  opacity: 0.6; 
}
.icon-container:hover .arrow {
  animation-duration: 1.5s; 
}
.icon-container:hover .face {
  animation: none;
  transform: translateY(-2px); 
}
</style>